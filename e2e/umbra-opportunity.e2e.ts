import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page, options: { scars?: number; otherFrame?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ scars = 3, otherFrame = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const weapon = { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd6', damageType: 'phy', burden: 1, feature: '' }
    const pc = { ...base, id: 'p', name: 'Guerriero inventato', classId: 'warrior', subclass: 'Chiamata dello Sterminatore', scars, hope: 3, stressMarked: 2, primaryWeapon: weapon, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, notes: 'GM_ONLY opportunità', effects: [{ id: 'later', name: 'Attacco futuro inventato', source: 'Test', conditions: [], expires: 'attack', modifiers: { attack: 4 } }] }
    const template = { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 6, stress: 3, atk: 0, damage: '1', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Attacco inventato', experiences: [], features: [] }
    const combat = { id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY nemico' }] }
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: otherFrame ? 'other' : 'imp-frame-l-era-di-umbra', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    for (const [key, value] of Object.entries({ pcs: [pc], campaign, combat, fear: 4, log: [], lastRoll: null })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, options)
  await page.goto('/#/scontro'); await page.reload()
  await page.getByRole('button', { name: 'Opportunità / Esperienze…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Reazioni · Nemico inventato', exact: true })
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'campaign', 'combat', 'fear', 'log', 'lastRoll'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
async function chooseDice(d: Locator, crit = false) {
  await d.getByLabel('Dadi della procedura tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Speranza della reazione', { exact: true }).fill(crit ? '6' : '8')
  await d.getByLabel('Paura della reazione', { exact: true }).fill(crit ? '6' : '7')
  await d.getByLabel('Confermo il tentativo di uscire dalla Mischia', { exact: true }).check()
}
async function prepare(d: Locator, crit = false) {
  await chooseDice(d, crit); await d.getByRole('button', { name: 'Tira la reazione di opportunità', exact: true }).click()
  await d.getByLabel('Danno della tua arma primaria', { exact: true }).check()
  if (crit) await d.getByLabel('Impedisci lo spostamento · conferma narrativa GM', { exact: true }).check()
}
const confirm = (d: Locator) => d.getByRole('button', { name: 'Conferma opportunità una sola volta', exact: true })

test('base tirata o manuale: un bonus solo, annullamento, Undo, ricarica e riservatezza', async ({ page, context }, info) => {
  let d = await seed(page); const before = await read(page); await prepare(d)
  await page.evaluate(() => { Math.random = () => 0 })
  const field = d.getByLabel('Danno di opportunità prima delle Cicatrici', { exact: true })
  for (let i = 0; i < 2; i++) { await d.getByRole('button', { name: /^Tira danno / }).click(); await expect(field).toHaveValue('2'); await expect(d).toContainText('Totale prima delle resistenze: 5.') }
  await field.fill('4'); await expect(d).toContainText('Totale prima delle resistenze: 7.')
  expect(await read(page)).toEqual(before)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`opportunita-cicatrici-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  await page.getByRole('button', { name: 'Opportunità / Esperienze…', exact: true }).click(); d = page.getByRole('dialog')
  await prepare(d); await d.getByLabel('Danno di opportunità prima delle Cicatrici', { exact: true }).fill('4'); await confirm(d).click()
  const after = await read(page)
  expect(after.combat.adversaries[0]).toMatchObject({ hpMarked: 2, acted: false }); expect(after.combat.resolvedEventIds).toHaveLength(1)
  expect(after.pcs).toEqual(before.pcs); expect(after.fear).toBe(before.fear); expect(after.campaign).toEqual(before.campaign)
  expect(after.lastRoll.reaction).toBe(true); expect(after.log[0].text).toContain('+3 dalle Cicatrici incluso')
  await expect(confirm(d)).toBeDisabled()
  await d.getByLabel('Chiudi', { exact: true }).click(); await page.keyboard.press('Control+z')
  expect((await read(page)).combat).toEqual(before.combat)
  await page.getByRole('button', { name: 'Opportunità / Esperienze…', exact: true }).click(); d = page.getByRole('dialog')
  await prepare(d); await d.getByLabel('Danno di opportunità prima delle Cicatrici', { exact: true }).fill('4'); await confirm(d).click()
  await page.reload(); expect((await read(page)).combat.adversaries[0].hpMarked).toBe(2)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

for (const resistance of ['none', 'resistant', 'immune'] as const) test(`critico di reazione, ${resistance}: bonus fisso prima delle resistenze`, async ({ page }) => {
  const d = await seed(page); const before = await read(page); await prepare(d, true)
  await d.getByLabel('Danno di opportunità prima delle Cicatrici', { exact: true }).fill('8')
  await d.getByRole('combobox', { name: 'Resistenza al danno', exact: true }).selectOption(resistance)
  await confirm(d).click(); const after = await read(page)
  expect(after.combat.adversaries[0].hpMarked).toBe(resistance === 'none' ? 3 : resistance === 'resistant' ? 2 : 0)
  expect(after.pcs).toEqual(before.pcs); expect(after.fear).toBe(before.fear)
})

test('altro modello conserva base e danno ordinari', async ({ page }) => {
  const d = await seed(page, { otherFrame: true }); await prepare(d)
  await expect(d).not.toContainText('La Forza dell’Odio')
  await d.getByLabel('Danno di opportunità', { exact: true }).fill('4'); await confirm(d).click()
  expect((await read(page)).combat.adversaries[0].hpMarked).toBe(1)
})

test('Cicatrici non valide bloccano la preparazione senza pubblicare il tiro', async ({ page }) => {
  const d = await seed(page, { scars: 7 }); await chooseDice(d); const before = await read(page)
  await d.getByRole('button', { name: 'Tira la reazione di opportunità', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('correggi le Cicatrici'); expect(await read(page)).toEqual(before)
})

for (const phase of ['prepare', 'damage', 'apply'] as const) test(`campagna salvata altrove blocca ${phase} prima di dadi o scritture`, async ({ page }) => {
  const d = await seed(page)
  if (phase === 'prepare') await chooseDice(d)
  else { await prepare(d); await d.getByLabel('Danno di opportunità prima delle Cicatrici', { exact: true }).fill('4') }
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:campaign', value = JSON.parse(localStorage.getItem(k)!); value.frame.id = 'other'; localStorage.setItem(k, JSON.stringify(value)); Math.random = () => { throw new Error('Non deve tirare') } })
  const before = await read(page)
  if (phase === 'prepare') await d.getByRole('button', { name: 'Tira la reazione di opportunità', exact: true }).click()
  else if (phase === 'damage') await d.getByRole('button', { name: /^Tira danno / }).click()
  else await confirm(d).click()
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})
