import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, options: { stress?: number; foundation?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ stress = 0, foundation = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: 'Carnefice inventato', classId: 'assassin', subclass: 'Gilda dei Carnefici', subclassStage: foundation ? 'foundation' : 'specialization', coreRules: 'manual', level: 5, proficiency: 2, hope: 3, stressMarked: stress, stressMax: 6, traits: { ...base.traits, agility: 3 }, notes: 'GM_ONLY Colpo Mortale', primaryWeapon: { id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Melee', damage: 'd6+30', damageType: 'phy', burden: 1, feature: '' }, secondaryWeapon: null }
    localStorage.setItem(`${k}pcs`, JSON.stringify([pc]))
    const template = { id: 't', name: 'Creatura inventata', source: 'custom', tier: 1, type: 'Standard', difficulty: 5, major: 10, severe: 20, hp: 5, stress: 1, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: '', experiences: [], features: [] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Bersaglio ${id} inventato`, template, hpMarked: 3, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY nemico' })) }))
    localStorage.setItem(`${k}fear`, '4')
  }, options)
  await page.goto('/#/sessione'); await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary'); await dice.getByLabel('Difficoltà', { exact: true }).fill('5')
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check(); await dice.getByLabel('Dado Speranza', { exact: true }).fill('10'); await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click(); await dice.getByRole('button', { name: /^Tira danni/ }).click()
  return dice
}
const read = (page: Page) => page.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), combat: JSON.parse(localStorage.getItem(`${k}combat`)!), fear: localStorage.getItem(`${k}fear`), log: JSON.parse(localStorage.getItem(`${k}log`)!), lastRoll: localStorage.getItem(`${k}lastRoll`) } })
async function open(page: Page) {
  await page.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
}
const severe = 'Confermo danno almeno Grave inflitto al bersaglio, dopo resistenze ed effetti'
const timing = 'Confermo momento, portate e conseguenze non ancora applicate'
async function selectDeath(page: Page) {
  const d = await open(page); await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('assassin-death-strike')
  await d.getByLabel('Bersaglio originario dell’attacco', { exact: true }).selectOption('a')
  return d
}

test('Colpo Mortale dopo Primo Colpo: consenso, annullamento, uno Stress e un solo PF, privacy desktop', async ({ page, context }, info) => {
  const dice = await seed(page)
  let d = await open(page); await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('assassin-first-strike')
  await d.getByLabel('Confermo il primo colpo riuscito della scena, inclusi i tiri fuori dall’app', { exact: true }).check()
  await d.getByLabel(timing, { exact: true }).check(); await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  const before = await read(page); d = await selectDeath(page)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`colpo-mortale-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Chiudi', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await selectDeath(page); await d.getByLabel(timing, { exact: true }).check(); await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Grave'); expect(await read(page)).toEqual(before)
  await d.getByLabel(severe, { exact: true }).check(); await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0].stressMarked).toBe(1); expect(after.pcs[0].hope).toBe(before.pcs[0].hope); expect(after.fear).toBe(before.fear); expect(after.lastRoll).toBe(before.lastRoll)
  expect(after.combat.adversaries[0].hpMarked).toBe(4); expect(after.combat.adversaries[1]).toEqual(before.combat.adversaries[1])
  expect(after.log.filter((e: { kind: string }) => e.kind === 'roll')).toEqual(before.log.filter((e: { kind: string }) => e.kind === 'roll'))
  await expect(dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
  await page.reload(); expect((await read(page)).pcs[0].stressMarked).toBe(1); expect((await read(page)).combat.adversaries[0].hpMarked).toBe(4)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY'); await expect(players.locator('body')).not.toContainText('Colpo Mortale')
})

test('Stress pieno blocca Colpo Mortale senza traboccamento o PF aggiuntivi', async ({ page }) => {
  await seed(page, { stress: 6 }); const before = await read(page), d = await selectDeath(page)
  await d.getByLabel(severe, { exact: true }).check(); await d.getByLabel(timing, { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Stress'); expect(await read(page)).toEqual(before)
})

test('la Base non eredita Colpo Mortale dal livello del personaggio', async ({ page }) => {
  await seed(page, { foundation: true }); const d = await open(page)
  await expect(d.getByRole('option', { name: 'Colpo Mortale · 1 Stress', exact: true })).toHaveCount(0)
  await expect(d.getByRole('option', { name: 'Primo Colpo · danni doppi', exact: true })).toHaveCount(1)
})

test('Colpo Mortale rifiuta PF cambiati altrove prima del pagamento', async ({ page }) => {
  await seed(page); const d = await selectDeath(page)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:combat', c = JSON.parse(localStorage.getItem(k)!); c.adversaries[0].hpMarked = 4; localStorage.setItem(k, JSON.stringify(c)) })
  const before = await read(page)
  await d.getByLabel(severe, { exact: true }).check(); await d.getByLabel(timing, { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('altra finestra'); expect(await read(page)).toEqual(before)
})

test('cambiare bersaglio o capacità richiede un nuovo consenso sul danno Grave', async ({ page }) => {
  await seed(page); const before = await read(page), d = await selectDeath(page)
  await d.getByLabel(severe, { exact: true }).check(); await d.getByLabel(timing, { exact: true }).check()
  await d.getByLabel('Bersaglio originario dell’attacco', { exact: true }).selectOption('b')
  await expect(d.getByLabel(severe, { exact: true })).not.toBeChecked()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Grave'); expect(await read(page)).toEqual(before)
  await d.getByLabel(severe, { exact: true }).check()
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('assassin-first-strike')
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('assassin-death-strike')
  await expect(d.getByLabel(severe, { exact: true })).not.toBeChecked()
  expect(await read(page)).toEqual(before)
})
