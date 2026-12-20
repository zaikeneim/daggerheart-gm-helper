import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, secondary = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((secondary) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: 'Assassino inventato', classId: secondary ? 'wizard' : 'assassin', subclass: secondary ? 'Scuola della Conoscenza' : 'Gilda dei Carnefici', subclassStage: secondary ? 'mastery' : 'foundation', coreRules: 'manual', level: 5, proficiency: 2, hope: 3, traits: { ...base.traits, agility: 3 }, notes: 'GM_ONLY primo colpo', primaryWeapon: { id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Melee', damage: 'd6+2', damageType: 'phy', burden: 1, feature: '' }, secondaryWeapon: null, ...(secondary ? { multiclass: { classId: 'assassin', subclass: 'Gilda dei Carnefici', spellcastTrait: '' } } : {}) }
    localStorage.setItem(`${k}pcs`, JSON.stringify([pc])); localStorage.setItem(`${k}fear`, '4')
  }, secondary)
  await page.goto('/#/sessione'); await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  return page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
}
const read = (page: Page) => page.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), fear: localStorage.getItem(`${k}fear`), log: JSON.parse(localStorage.getItem(`${k}log`)!), lastRoll: localStorage.getItem(`${k}lastRoll`) } })
async function attack(dice: ReturnType<Page['getByRole']>, difficulty = '5', crit = false) {
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await dice.getByLabel('Difficoltà', { exact: true }).fill(difficulty)
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill(crit ? '10' : '2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}
async function open(page: Page) {
  await page.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('assassin-first-strike')
  return d
}
const first = 'Confermo il primo colpo riuscito della scena, inclusi i tiri fuori dall’app'
async function apply(d: ReturnType<Page['getByRole']>) {
  await d.getByLabel(first, { exact: true }).check()
  await d.getByLabel('Confermo momento, portate e conseguenze non ancora applicate', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
}

test('Primo Colpo: critico, consenso, annullamento, danni doppi e privacy desktop', async ({ page, context }, info) => {
  const dice = await seed(page); await attack(dice, '5', true)
  await dice.getByRole('button', { name: /^Tira danni/ }).click()
  const before = await read(page), raw = before.log.find((e: { kind: string; text: string }) => e.kind === 'roll' && e.text.includes(': danni con ')).text as string
  const total = Number(raw.match(/= (\d+)$/)![1])
  let d = await open(page)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`primo-colpo-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await d.getByRole('button', { name: 'Chiudi', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page)
  await d.getByLabel('Confermo momento, portate e conseguenze non ancora applicate', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('primo colpo'); expect(await read(page)).toEqual(before)
  await apply(d)
  const after = await read(page)
  expect(after.log[0].text).toContain(`${total} → ${total * 2}`)
  expect(after.pcs[0].hope).toBe(before.pcs[0].hope); expect(after.fear).toBe(before.fear); expect(after.lastRoll).toBe(before.lastRoll)
  expect(after.pcs[0].effects.filter((e: { id: string }) => e.id.startsWith('hf:first-strike:used:'))).toHaveLength(1)
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toBeDisabled()
  await expect(dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('GM_ONLY'); await expect(players.locator('body')).not.toContainText('Primo Colpo')
})

test('il primo successo consuma la precedenza anche senza tirare danni; persiste fino alla nuova scena', async ({ page }) => {
  let dice = await seed(page); await attack(dice)
  const before = await read(page)
  expect(before.pcs[0].effects.filter((e: { id: string }) => e.id.startsWith('hf:first-strike:ready:'))).toHaveLength(1)
  await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await attack(dice); await dice.getByRole('button', { name: /^Tira danni/ }).click()
  await expect(dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
  expect((await read(page)).pcs[0].effects).toEqual(before.pcs[0].effects)
  await dice.getByRole('button', { name: 'Chiudi', exact: true }).click(); await page.getByRole('button', { name: 'Nuova scena', exact: true }).click()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click(); await attack(dice)
  await dice.getByRole('button', { name: /^Tira danni/ }).click(); const d = await open(page); await apply(d)
  expect((await read(page)).pcs[0].effects.some((e: { id: string }) => e.id.startsWith('hf:first-strike:used:'))).toBe(true)
})

test('Base multiclasse: fallimento non consuma; senza Difficoltà servono conferme del colpo', async ({ page }) => {
  const dice = await seed(page, true); await attack(dice, '40')
  expect((await read(page)).pcs[0].effects.some((e: { id: string }) => e.id.startsWith('hf:first-strike:ready:'))).toBe(false)
  await attack(dice, '')
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toBeDisabled()
  await dice.getByLabel('Confermo che l’attacco senza Difficoltà ha colpito', { exact: true }).check()
  await dice.getByRole('button', { name: /^Tira danni/ }).click(); const d = await open(page)
  const before = await read(page); await apply(d); await expect(d.getByRole('alert')).toContainText('colpo riuscito'); expect(await read(page)).toEqual(before)
  await d.getByLabel('Confermo che l’attacco senza Difficoltà è riuscito', { exact: true }).check(); await apply(d)
  expect((await read(page)).pcs[0].effects.some((e: { id: string }) => e.id.startsWith('hf:first-strike:used:'))).toBe(true)
})

test('salvataggio concorrente del diario blocca Primo Colpo senza sovrascriverlo', async ({ page }) => {
  const dice = await seed(page); await attack(dice); await dice.getByRole('button', { name: /^Tira danni/ }).click()
  const d = await open(page)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:log', log = JSON.parse(localStorage.getItem(k)!); log.push({ id: 'external', kind: 'note', text: 'Nota concorrente', ts: 1 }); localStorage.setItem(k, JSON.stringify(log)) })
  const before = await read(page); await apply(d)
  await expect(d.getByRole('alert')).toContainText('altra finestra'); expect(await read(page)).toEqual(before)
})

test('anteprima senza applicazione non riserva né raddoppia Primo Colpo', async ({ page }) => {
  const dice = await seed(page)
  await dice.getByLabel('Applica Speranza/Paura', { exact: true }).uncheck(); await attack(dice)
  await dice.getByRole('button', { name: /^Tira danni/ }).click()
  expect((await read(page)).pcs[0].effects?.some((e: { id: string }) => e.id.startsWith('hf:first-strike:')) ?? false).toBe(false)
  await expect(dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
})
