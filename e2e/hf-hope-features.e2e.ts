import { expect, test, type Page } from '@playwright/test'

/** Strega, Warlock e alleato inventati; Dualità al tavolo per esiti certi. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, pcs: { id: string; name: string; classId: string; hope: number }[]) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((pcs) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    localStorage.setItem(`${k}pcs`, JSON.stringify(pcs.map((p) => ({ ...base, ...p, subclass: '', coreRules: 'manual', stressMarked: 0, hpMarked: 0, effects: [] }))))
    localStorage.setItem(`${k}fear`, '0'); localStorage.setItem(`${k}log`, '[]')
  }, pcs)
  await page.goto('/#/sessione'); await page.reload()
}
async function roll(page: Page, pcId: string, hope: number, fear: number) {
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption(pcId)
  await dice.getByLabel('Difficoltà', { exact: true }).fill('15')
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill(String(hope))
  await dice.getByLabel('Dado Paura', { exact: true }).fill(String(fear))
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
  return dice
}
const state = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!), roll: JSON.parse(localStorage.getItem('daggerheart-gm-helper:lastRoll')!) }))

test('Fascino della Strega: il tiro fallito dell’alleato diventa un successo con Paura, una sola volta', async ({ page }) => {
  await seed(page, [{ id: 'w', name: 'Strega inventata', classId: 'witch', hope: 5 }, { id: 'a', name: 'Alleato inventato', classId: 'warrior', hope: 2 }])
  const dice = await roll(page, 'a', 3, 6)
  expect((await state(page)).fear).toBe(1)
  await dice.getByText('Privilegi Speranza · rettifica del tiro', { exact: true }).click()
  const pay = dice.getByRole('button', { name: 'Paga e rettifica lo stesso tiro', exact: true })
  await dice.getByLabel('Privilegio e possessore', { exact: true }).selectOption('witch-charm:w')
  await expect(pay).toBeDisabled()
  await dice.getByLabel('Confermo portata, consenso e bersaglio del privilegio', { exact: true }).check()
  await dice.getByLabel('Confermo fallimento definitivo, 3 Speranze e conseguenze non ancora risolte', { exact: true }).check()
  await pay.click()
  await expect(pay).toHaveCount(0)
  await page.reload()
  const s = await state(page)
  expect(s.pcs.map((p: { hope: number }) => p.hope)).toEqual([2, 2])
  expect(s.fear).toBe(1)
  expect(s.roll).toMatchObject({ hope: 3, fear: 6, label: 'Successo con Paura' })
})

test('Dono del Patrono: rilancio con vantaggio del proprio tiro, revocando la Speranza del fallimento', async ({ page }) => {
  await seed(page, [{ id: 'k', name: 'Warlock inventato', classId: 'warlock', hope: 5 }, { id: 'a', name: 'Alleato inventato', classId: 'warrior', hope: 2 }])
  const dice = await roll(page, 'k', 6, 3)
  const before = await state(page)
  expect(before.pcs[0].hope).toBe(6)
  await dice.getByText('Privilegi Speranza · rettifica del tiro', { exact: true }).click()
  await expect(dice.getByLabel('Privilegio e possessore', { exact: true }).locator('option')).toHaveCount(2)
  await dice.getByLabel('Privilegio e possessore', { exact: true }).selectOption('patron-boon:k')
  await dice.getByLabel('Dadi del rilancio al tavolo', { exact: true }).check()
  await dice.getByLabel('Speranza del rilancio', { exact: true }).fill('10')
  await dice.getByLabel('Paura del rilancio', { exact: true }).fill('2')
  await dice.getByLabel('D6 vantaggio del rilancio', { exact: true }).fill('4')
  await dice.getByLabel('Confermo portata, consenso e bersaglio del privilegio', { exact: true }).check()
  await dice.getByLabel('Confermo fallimento definitivo, 3 Speranze e conseguenze non ancora risolte', { exact: true }).check()
  await dice.getByRole('button', { name: 'Paga e rettifica lo stesso tiro', exact: true }).click()
  await expect(dice.getByRole('button', { name: 'Paga e rettifica lo stesso tiro', exact: true })).toHaveCount(0)
  const s = await state(page)
  // 6 − 1 revocata − 3 del Dono + 1 del successo con Speranza
  expect(s.pcs[0].hope).toBe(3); expect(s.fear).toBe(0)
  // stessi modificatori del tiro originale; cambiano i Dualità e si aggiunge il d6 del vantaggio
  expect(s.roll).toMatchObject({ hope: 10, fear: 2, total: before.roll.total - 9 + 16, label: 'Successo con Speranza' })
})
