import { expect, test, type Page } from '@playwright/test'

async function setup(page: Page, classId = 'sorcerer', subclass = 'Potere Primordiale', state = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(({ classId, subclass, state }) => {
    const key = 'daggerheart-gm-helper:pcs', pc = JSON.parse(localStorage.getItem(key)!)[0]
    localStorage.setItem(key, JSON.stringify([{ ...pc, id: 'p', name: 'Eroe inventato', classId, subclass, subclassStage: 'mastery', proficiency: 2, hope: 5, classState: state, primaryWeapon: { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd6+2', damageType: 'mag', burden: 1, feature: '' } }]))
    const template = { id: 't', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 14, major: 5, severe: 10, hp: 8, stress: 3, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: '', experiences: [], features: [] }
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: ['a', 'b', 'c'].map((id) => ({ id, label: `Nemico ${id}`, template: { ...template, difficulty: id === 'b' ? 99 : 5 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' })) }))
  }, { classId, subclass, state })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('p')
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await dice.getByLabel('Difficoltà', { exact: true }).fill('5')
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
  await dice.getByRole('button', { name: /^Tira danni/ }).click()
  await dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
}
async function apply(d: ReturnType<Page['getByRole']>) {
  await d.getByLabel('Confermo momento, portate e conseguenze non ancora applicate', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
}
test('Magia Volatile paga una volta e conserva il danno modificato, dialogo desktop', async ({ page }, info) => {
  const d = await setup(page)
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('volatile')
  await d.getByRole('checkbox', { name: /^Dado 1:/ }).check()
  await d.getByLabel('Nuovi valori al tavolo · vuoto per tirare nell’app', { exact: true }).fill('6')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`danno-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await apply(d)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].hope)).toBe(3)
  await expect(page.getByRole('button', { name: /^Tira danni/ })).toBeDisabled()
})
test('Infusione viene consumata e mostra il bonus senza un secondo evento di tiro', async ({ page }) => {
  const d = await setup(page, 'sorcerer', 'Potere Primordiale', { infused: true })
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('infused-damage')
  const logs = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!).filter((e: { kind: string }) => e.kind === 'roll').length)
  await apply(d)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].classState.infused)).toBe(false)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!).filter((e: { kind: string }) => e.kind === 'roll').length)).toBe(logs)
})
test('Ranger confronta i bersagli aggiuntivi senza applicare il danno al primo', async ({ page }) => {
  const d = await setup(page, 'ranger', 'Apripista')
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('ranger-extra')
  await d.getByLabel('Bersaglio originario dell’attacco', { exact: true }).selectOption('a')
  await d.getByRole('checkbox', { name: 'Nemico b', exact: true }).check()
  await d.getByRole('checkbox', { name: 'Nemico c', exact: true }).check()
  await apply(d)
  const enemies = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!).adversaries)
  expect(enemies[0].hpMarked).toBe(0); expect(enemies[1].hpMarked).toBe(0); expect(enemies[2].hpMarked).toBeGreaterThan(0)
})

test('Combinazione di Colpi usa la catena fisica una sola volta dopo il danno', async ({ page }) => {
  const d = await setup(page, 'brawler', 'Juggernaut')
  await d.getByRole('combobox', { name: 'Capacità da risolvere', exact: true }).selectOption('brawler-combo')
  await d.getByLabel('Catena Combo al tavolo', { exact: true }).fill('2 4 4 1')
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  await apply(d)
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(after.stressMarked).toBe(before.stressMarked + 1)
  expect(after.hpMarked).toBe(before.hpMarked)
  await expect(page.getByRole('button', { name: /^Tira danni/ })).toBeDisabled()
  await expect(page.getByRole('complementary', { name: 'Tiro di dadi' }).getByText(/catena d4 \[2, 4, 4, 1\] = \+11 fissi/)).toBeVisible()
})
