import { expect, test, type Page } from '@playwright/test'

/** Avversario Terranamante e PG inventati. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    localStorage.setItem(`${k}pcs`, JSON.stringify([{ ...base, id: 'a', name: 'Eroe inventato', coreRules: 'manual', hope: 3, proficiency: 2, stressMarked: 0, hpMarked: 0, effects: [] }]))
    const template = { id: 't', name: 'Druido corrotto inventato', source: 'custom', tier: 2, type: 'Standard', difficulty: 13, major: 6, severe: 12, hp: 8, stress: 3, atk: 1, damage: 'd8', damageType: 'mag', range: 'Close', description: '', motives: '', attackName: 'Rovi', experiences: [], features: [{ name: 'Terranamante', kind: 'Passive', text: 'Testo inventato.', fearCost: 0, stressCost: 0 }] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, gmActivations: 0, spotlightOwnerId: null, adversaries: [{ id: 'e', label: 'Druido corrotto', template, hpMarked: 0, stressMarked: 0, acted: false, activations: 0, activationOpen: false, defeated: false, tokens: 0, conditions: [], notes: '' }] }))
    localStorage.setItem(`${k}fear`, '2'); localStorage.setItem(`${k}log`, '[]')
  })
  await page.goto('/#/scontro'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!) }))

test('Ghiaccio: 1 Stress all’avversario, PG colpito Congelato e liberato con 1 Speranza', async ({ page }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Terranamante…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Terranamante · Druido corrotto', exact: true })
  await d.getByRole('combobox', { name: 'Effetto dell’habitat', exact: true }).selectOption('ice')
  await d.getByLabel('Eroe inventato', { exact: true }).check()
  await d.getByLabel('colpito · Eroe inventato', { exact: true }).check()
  await d.getByLabel('Dadi del Terranamante al tavolo', { exact: true }).fill('3 4')
  await d.getByLabel(/^Confermo habitat della posizione attuale/).check()
  await d.getByRole('button', { name: 'Segna 1 Stress e risolvi l’effetto', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('Ghiaccio')
  let s = await read(page)
  expect(s.combat.adversaries[0].stressMarked).toBe(1)
  expect(s.pcs[0].effects.some((e: { id: string }) => e.id.startsWith('terra:frozen:'))).toBe(true)
  await d.getByLabel('Chiudi', { exact: true }).click()
  await page.goto('/#/sessione'); await page.reload()
  await page.getByText(/^Effetti e risorse/).first().click()
  await page.getByRole('button', { name: 'Congelato · spendi 1 Speranza per liberarti', exact: true }).click()
  await expect.poll(async () => (await read(page)).pcs[0].effects.length).toBe(0)
  s = await read(page)
  expect(s.pcs[0].hope).toBe(2)
})
