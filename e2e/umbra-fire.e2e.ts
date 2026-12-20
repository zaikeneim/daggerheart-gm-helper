import { expect, test, type Page } from '@playwright/test'

async function seed(page: Page, options: { scars?: number; otherFrame?: boolean; redirect?: boolean; lastHp?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ scars = 3, otherFrame = false, redirect = false, lastHp = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: 'Druido inventato', coreRules: 'manual', classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'foundation', hpMax: 6, hpMarked: lastHp ? 5 : redirect ? 4 : 0, stressMax: 6, stressMarked: 0, armor: null, scars, hope: 3, classState: { channel: { element: 'fire', aura: false } }, notes: 'GM_ONLY fuoco' }
    const protector = { ...pc, id: 'g', name: 'Protettore inventato', hpMarked: 0, scars: 2, classId: 'guardian', subclass: 'Valoroso', subclassStage: 'mastery', multiclass: { classId: 'druid', subclass: 'Custode degli Elementi', spellcastTrait: 'knowledge' } }
    const template = { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 6, stress: 3, atk: 0, damage: '1', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Attacco inventato', experiences: [], features: [] }
    const combat = { id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY nemico' }] }
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: otherFrame ? 'other' : 'imp-frame-l-era-di-umbra', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    for (const [key, value] of Object.entries({ pcs: redirect ? [pc, protector] : [pc], campaign, combat, fear: 4, log: [], lastRoll: null })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, options)
  await page.goto('/#/sessione'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'campaign', 'combat', 'fear', 'log', 'lastRoll'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
async function open(page: Page, options: { redirect?: boolean; amount?: string } = {}) {
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Druido inventato', exact: true }) })
  await card.getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Danni a Druido inventato', exact: true })
  await d.getByRole('spinbutton', { name: 'Danno', exact: true }).fill(options.amount ?? '1')
  await d.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  if (options.redirect) await d.getByRole('combobox', { name: 'Protettore Fedele · 1 Stress al Guardiano, prende tutto il danno', exact: true }).selectOption('g')
  await d.getByRole('combobox', { name: 'Attaccante · per risposte elementali', exact: true }).selectOption('a')
  await d.getByLabel('Il danno proviene da un attacco riuscito', { exact: true }).check()
  await d.getByLabel('L’attaccante è in Mischia con il destinatario effettivo', { exact: true }).check()
  await d.getByLabel('Incarnazione di Fuoco · risposta magica all’attaccante in Mischia', { exact: true }).check()
  await d.getByLabel('D10 risposta di Fuoco', { exact: true }).fill('4')
  await d.getByLabel('Confermo portate e presupposti narrativi delle protezioni', { exact: true }).check()
  return d
}

test('d10 manuale e ripetuto, annullamento, applicazione atomica, Undo, ricarica e riservatezza', async ({ page, context }, info) => {
  await seed(page); const before = await read(page); let d = await open(page)
  await page.evaluate(() => { Math.random = () => 0 })
  for (let i = 0; i < 2; i++) { await d.getByRole('button', { name: 'Tira D10 risposta di Fuoco', exact: true }).click(); await expect(d.getByLabel('D10 risposta di Fuoco', { exact: true })).toHaveValue('1'); await expect(d).toContainText('Totale prima delle resistenze: 4.') }
  await d.getByLabel('D10 risposta di Fuoco', { exact: true }).fill('4'); await expect(d).toContainText('Totale prima delle resistenze: 7.')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`fuoco-cicatrici-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  expect(await read(page)).toEqual(before); await d.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page); await d.getByRole('button', { name: 'Applica', exact: true }).click(); await expect(d).toHaveCount(0)
  const after = await read(page)
  // Senza armatura, al livello 1 le soglie sono 1/2: il danno subito segna 2 PF.
  expect(after.pcs[0]).toMatchObject({ hpMarked: 2, stressMarked: 0, hope: 3, scars: 3 }); expect(after.combat.adversaries[0].hpMarked).toBe(2)
  expect(after.fear).toBe(before.fear); expect(after.campaign).toEqual(before.campaign); expect(after.lastRoll).toBeNull(); expect(after.log[0].text).toContain('+3 dalle Cicatrici incluso')
  await page.keyboard.press('Control+z'); expect((await read(page)).pcs).toEqual(before.pcs); expect((await read(page)).combat).toEqual(before.combat)
  d = await open(page); await d.getByRole('button', { name: 'Applica', exact: true }).click(); await page.reload()
  expect((await read(page)).combat.adversaries[0].hpMarked).toBe(2)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

for (const resistance of ['resistant', 'immune'] as const) test(`bonus prima della resistenza ${resistance}`, async ({ page }) => {
  await seed(page); const d = await open(page)
  await d.getByLabel('D10 risposta di Fuoco', { exact: true }).fill('8')
  await d.getByRole('combobox', { name: 'Resistenza dell’attaccante al Fuoco magico', exact: true }).selectOption(resistance)
  await d.getByRole('button', { name: 'Applica', exact: true }).click()
  expect((await read(page)).combat.adversaries[0].hpMarked).toBe(resistance === 'resistant' ? 2 : 0)
})

test('altro modello conserva il d10 ordinario', async ({ page }) => {
  await seed(page, { otherFrame: true }); const d = await open(page); await expect(d).not.toContainText('La Forza dell’Odio')
  await d.getByRole('button', { name: 'Applica', exact: true }).click(); expect((await read(page)).combat.adversaries[0].hpMarked).toBe(1)
})

test('destinatario effettivo usa le proprie Cicatrici', async ({ page }) => {
  await seed(page, { redirect: true, scars: 5 }); const d = await open(page, { redirect: true })
  await expect(d).toContainText('+2 dalle Cicatrici di Protettore inventato'); await expect(d).toContainText('Totale prima delle resistenze: 6.')
  await d.getByRole('button', { name: 'Applica', exact: true }).click(); const after = await read(page)
  expect(after.pcs[0].hpMarked).toBe(4); expect(after.pcs[1]).toMatchObject({ hpMarked: 2, stressMarked: 1 }); expect(after.combat.adversaries[0].hpMarked).toBe(2)
})

test('Grave e ultimo PF non cancellano la risposta del colpo', async ({ page }) => {
  await seed(page, { lastHp: true }); const d = await open(page, { amount: '100' })
  await d.getByRole('button', { name: 'Applica', exact: true }).click(); const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 6, classState: { channel: null } }); expect(after.combat.adversaries[0].hpMarked).toBe(2)
})

test('Cicatrici non valide bloccano dado e conferma senza scritture', async ({ page }) => {
  await seed(page, { scars: 7 }); const d = await open(page), before = await read(page)
  await page.evaluate(() => { Math.random = () => { throw new Error('Non deve tirare') } })
  await d.getByRole('button', { name: 'Tira D10 risposta di Fuoco', exact: true }).click()
  await expect(d.getByLabel('D10 risposta di Fuoco', { exact: true })).toHaveValue('4')
  await d.getByRole('button', { name: 'Applica', exact: true }).click(); await expect(d).toContainText('correggi le Cicatrici'); expect(await read(page)).toEqual(before)
})

for (const phase of ['roll', 'apply'] as const) test(`campagna salvata altrove blocca ${phase} prima di dadi o scritture`, async ({ page }) => {
  await seed(page); const d = await open(page)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:campaign', value = JSON.parse(localStorage.getItem(k)!); value.frame.id = 'other'; localStorage.setItem(k, JSON.stringify(value)); Math.random = () => { throw new Error('Non deve tirare') } })
  const before = await read(page)
  await d.getByRole('button', { name: phase === 'roll' ? 'Tira D10 risposta di Fuoco' : 'Applica', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})
