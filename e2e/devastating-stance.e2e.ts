import { expect, type Locator, type Page, test } from '@playwright/test'

async function seed(page: Page, options: { hope?: number; secondary?: boolean; aura?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ hope = 3, secondary = false, aura = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const owner = { ...base, id: 'p', name: 'Artista inventato', classId: secondary ? 'witch' : 'brawler', subclass: secondary ? 'Strega Liminale' : 'Artista Marziale', subclassStage: secondary ? 'mastery' : 'foundation', coreRules: 'manual', level: 8, proficiency: 3, hope, hf: { activeStance: 'crushing', stances: ['invigorating', 'reliable', 'crushing'], focus: 3 }, traits: { ...base.traits, agility: 3 }, primaryWeapon: { id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Far', damage: 'd6+30', damageType: 'phy', burden: 1, feature: '' }, secondaryWeapon: null, notes: 'GM_ONLY Devastante', ...(secondary ? { multiclass: { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: '' } } : {}) }
    const ally = { ...base, id: 'other', name: 'Alleato inventato', notes: 'GM_ONLY alleato', ...(aura ? { classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'specialization', classState: { channel: { element: 'fire', aura: true, allies: [] } } } : {}) }
    localStorage.setItem(`${k}pcs`, JSON.stringify([owner, ally]))
    const template = { id: 't', name: 'Creatura inventata', source: 'custom', tier: 1, type: 'Standard', difficulty: 5, major: 10, severe: 20, hp: 5, stress: 1, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: '', experiences: [], features: [] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Bersaglio ${id} inventato`, template, hpMarked: 3, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY avversario' })) }))
    localStorage.setItem(`${k}fear`, '4')
  }, options)
  await page.goto('/#/sessione'); await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  return page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
}
async function attack(d: Locator, hope = 10, fear = 2) {
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary'); await d.getByLabel('Difficoltà', { exact: true }).fill('5')
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check(); await d.getByLabel('Dado Speranza', { exact: true }).fill(String(hope)); await d.getByLabel('Dado Paura', { exact: true }).fill(String(fear))
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click(); await d.getByRole('button', { name: /^Tira danni/ }).click()
}
const read = (page: Page) => page.evaluate(() => {
  const k = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), combat: JSON.parse(localStorage.getItem(`${k}combat`)!), fear: localStorage.getItem(`${k}fear`), log: JSON.parse(localStorage.getItem(`${k}log`)!), lastRoll: localStorage.getItem(`${k}lastRoll`) }
})
async function open(page: Page) {
  await page.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('stance-crushing')
  await d.getByLabel('Bersaglio originario dell’attacco', { exact: true }).selectOption('a')
  return d
}
const severe = 'Confermo danno almeno Grave inflitto al bersaglio, dopo resistenze ed effetti'
const timing = 'Confermo momento, portate e conseguenze non ancora applicate'
async function apply(d: Locator) {
  await d.getByLabel(severe, { exact: true }).check(); await d.getByLabel(timing, { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
}

test('Devastante: consenso, annullamento, pagamento unico, persistenza e privacy desktop', async ({ page, context }, info) => {
  const dice = await seed(page); await attack(dice); const before = await read(page)
  let d = await open(page)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`posa-devastante-${width}.png`) })
    const bounds = await d.boundingBox(); expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await d.getByRole('button', { name: 'Chiudi', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page); await d.getByLabel(timing, { exact: true }).check(); await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Grave'); expect(await read(page)).toEqual(before)
  await apply(d); const after = await read(page)
  expect(after.pcs[0].hope).toBe(before.pcs[0].hope - 1); expect(after.pcs[0].stressMarked).toBe(before.pcs[0].stressMarked); expect(after.pcs[0].hf).toEqual(before.pcs[0].hf)
  expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.combat.adversaries[0]).toMatchObject({ hpMarked: 4, stressMarked: 0 }); expect(after.combat.adversaries[1]).toEqual(before.combat.adversaries[1])
  expect(after.fear).toBe(before.fear); expect(after.lastRoll).toBe(before.lastRoll)
  expect(after.log.filter((entry: { kind: string }) => entry.kind === 'roll')).toEqual(before.log.filter((entry: { kind: string }) => entry.kind === 'roll'))
  await expect(dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
  await page.reload(); expect((await read(page)).pcs[0].hope).toBe(after.pcs[0].hope); expect((await read(page)).combat.adversaries[0].hpMarked).toBe(4)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('GM_ONLY'); await expect(players.locator('body')).not.toContainText('Posa Devastante')
})

test('Devastante: Speranza insufficiente non paga e non applica il PF', async ({ page }) => {
  const dice = await seed(page, { hope: 0 }); await attack(dice, 2, 10); const before = await read(page), d = await open(page)
  await apply(d); await expect(d.getByRole('alert')).toContainText('Speranza'); expect(await read(page)).toEqual(before)
})

test('Devastante resta disponibile dalla Base multiclasse al rango 4', async ({ page }) => {
  const dice = await seed(page, { secondary: true }); await attack(dice); const before = await read(page), d = await open(page)
  await apply(d); const after = await read(page)
  expect(after.pcs[0].hope).toBe(before.pcs[0].hope - 1); expect(after.combat.adversaries[0].hpMarked).toBe(4)
})

test('Devastante: PF modificati altrove bloccano prima del pagamento', async ({ page }) => {
  const dice = await seed(page); await attack(dice); const d = await open(page)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:combat', c = JSON.parse(localStorage.getItem(k)!); c.adversaries[0].hpMarked = 4; localStorage.setItem(k, JSON.stringify(c)) })
  const before = await read(page); await apply(d)
  await expect(d.getByRole('alert')).toContainText('altra finestra'); expect(await read(page)).toEqual(before)
})

test('Devastante: cambio bersaglio o capacità azzera il consenso sulla gravità', async ({ page }) => {
  const dice = await seed(page, { aura: true }); await attack(dice); const before = await read(page), d = await open(page)
  await d.getByLabel(severe, { exact: true }).check(); await d.getByLabel(timing, { exact: true }).check()
  await d.getByLabel('Bersaglio originario dell’attacco', { exact: true }).selectOption('b')
  await expect(d.getByLabel(severe, { exact: true })).not.toBeChecked()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click(); await expect(d.getByRole('alert')).toContainText('Grave'); expect(await read(page)).toEqual(before)
  await d.getByLabel(severe, { exact: true }).check(); await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('fire-aura')
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('stance-crushing')
  await expect(d.getByLabel(severe, { exact: true })).not.toBeChecked(); expect(await read(page)).toEqual(before)
})
