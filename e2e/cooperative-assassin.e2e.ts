import { expect, test, type Locator, type Page } from '@playwright/test'

/** Assassino e compagno inventati; Dualità al tavolo e danni con generatore fissato. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, difficulty: string) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const traits = { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }
    const blade = { id: 'blade', name: 'Lama inventata', category: 'primary', tier: 1, trait: 'Finesse', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '', source: 'custom' }
    const a = { ...base, id: 'a', name: 'Assassino inventato', classId: 'assassin', subclass: 'Gilda dei Carnefici', subclassStage: 'mastery', level: 8, traits, hope: 6, stressMax: 6, stressMarked: 0, coreRules: 'manual', primaryWeapon: blade, effects: [] }
    const b = { ...base, id: 'b', name: 'Compagno inventato', classId: 'warrior', subclass: '', level: 8, traits, hope: 5, coreRules: 'manual' }
    localStorage.setItem(`${k}pcs`, JSON.stringify([a, b])); localStorage.setItem(`${k}fear`, '2')
  })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
  await d.getByLabel('Difficoltà del tiro', { exact: true }).fill(difficulty)
  await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  await d.getByLabel(/^Questo è un attacco 1/).check()
  await d.getByRole('combobox', { name: 'Arma dell’attacco 1', exact: true }).selectOption('blade')
  for (const [label, value] of [['Speranza 1', '8'], ['Paura 1', '3'], ['Speranza 2', '7'], ['Paura 2', '2']]) await d.getByLabel(label, { exact: true }).fill(value)
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  return d
}
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
const apply = (d: Locator) => d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()

test('Combinato riuscito: Primo Colpo raddoppia solo il contributo dell’Assassino', async ({ page }) => {
  const d = await seed(page, '10')
  await apply(d)
  await expect.poll(async () => (await saved(page))[0].effects.some((e: { id: string }) => e.id.startsWith('hf:first-strike:ready:'))).toBe(true)
  await page.evaluate(() => { Math.random = () => 0 })
  await d.getByLabel('Danni partecipante 1', { exact: true }).fill('2d8')
  await d.getByLabel('Danni partecipante 2', { exact: true }).fill('1d6')
  await d.getByRole('button', { name: 'Tira i danni combinati', exact: true }).click()
  await expect(d.getByText('3 danni fisici', { exact: true })).toBeVisible()
  await d.getByRole('button', { name: 'Capacità sul contributo di Assassino inventato…', exact: true }).click()
  const m = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
  await expect(m.getByRole('combobox', { name: 'Capacità da risolvere', exact: true }).locator('option')).toHaveText(['Primo Colpo · danni doppi', 'Colpo Mortale · 1 Stress'])
  await m.getByLabel('Confermo il primo colpo riuscito della scena, inclusi i tiri fuori dall’app', { exact: true }).check()
  await m.getByLabel('Confermo momento, portate e conseguenze non ancora applicate', { exact: true }).check()
  await m.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  await expect(d.getByText('5 danni fisici', { exact: true })).toBeVisible()
  await expect.poll(async () => (await saved(page))[0].effects.some((e: { id: string }) => e.id.startsWith('hf:first-strike:used:'))).toBe(true)
  await page.reload()
  expect((await saved(page))[0].effects.some((e: { id: string }) => e.id.startsWith('hf:first-strike:used:'))).toBe(true)
})

test('Combinato fallito: Colpo Preciso trasforma l’attacco tenuto in successo per 1 Speranza', async ({ page }) => {
  const d = await seed(page, '30')
  const precise = d.getByLabel('Colpo Preciso · Assassino inventato: 1 Speranza, l’attacco fallito diventa un successo · una volta per riposo lungo', { exact: true })
  await precise.check()
  await apply(d)
  await expect.poll(async () => (await saved(page))[0].effects.map((e: { id: string }) => e.id)).toContain('hf:true-strike:spent')
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!))
  expect(log[0].text).toContain('Colpo Preciso, 1 Speranza')
  const pcs = await saved(page)
  expect(pcs[0].effects.map((e: { id: string }) => e.id)).toContain('hf:true-strike:spent')
  // iniziatore: 6 − 3 del Combinato − 1 Colpo Preciso + 1 con Speranza
  expect(pcs[0].hope).toBe(3)
  await expect(d.getByRole('button', { name: 'Tira i danni combinati', exact: true })).toBeVisible()
})
