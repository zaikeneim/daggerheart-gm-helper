import { expect, type Page, test } from '@playwright/test'

/** Artista Marziale, arma e avversario inventati; Dualità al tavolo. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, stance: string) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((stance) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const staff = { id: 'w', name: 'Bastone inventato', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '', source: 'custom' }
    const p = { ...base, id: 'p', name: 'Artista inventato', classId: 'brawler', subclass: 'Artista Marziale', subclassStage: 'mastery', level: 8, proficiency: 3, coreRules: 'manual', hope: 3, effects: [], traits: { ...base.traits, strength: 2 }, primaryWeapon: staff, hf: { activeStance: stance, stances: [stance], focus: 2 } }
    localStorage.setItem(`${k}pcs`, JSON.stringify([p]))
    const template = { id: 't', name: 'Creatura inventata', source: 'custom', tier: 1, type: 'Standard', difficulty: 5, major: 10, severe: 20, hp: 5, stress: 1, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: '', experiences: [], features: [] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Bersaglio inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' }] }))
  }, stance)
  await page.goto('/#/sessione'); await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await d.getByLabel('Difficoltà', { exact: true }).fill('5'); await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Dado Speranza', { exact: true }).fill('10'); await d.getByLabel('Dado Paura', { exact: true }).fill('2')
  return d
}
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])

test('Affinata: 1 Focus prima del tiro e un dado dell’arma in più per questo attacco', async ({ page }) => {
  const d = await seed(page, 'honed')
  await d.getByLabel(/^Posa Affinata: 1 Focus prima del tiro/).check()
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(d.getByRole('button', { name: /^Tira danni 4d8/ })).toBeVisible()
  expect((await read(page)).hf.focus).toBe(1)
  await expect(d.getByLabel(/^Posa Affinata/)).not.toBeChecked()
})

test('Favorita: il tratto scelto si aggiunge al danno già tirato, una sola volta', async ({ page }) => {
  const d = await seed(page, 'favored')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click(); await d.getByRole('button', { name: /^Tira danni/ }).click()
  await page.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  const m = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
  await m.getByLabel('Capacità da risolvere', { exact: true }).selectOption('stance-favored')
  await m.getByLabel('Tratto della Posa Favorita', { exact: true }).selectOption('strength')
  await m.getByLabel('Confermo momento, portate e conseguenze non ancora applicate', { exact: true }).check()
  await m.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  await expect(m).toHaveCount(0)
  await page.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true }).getByLabel('Capacità da risolvere', { exact: true }).locator('option[value="stance-favored"]')).toHaveCount(0)
})
