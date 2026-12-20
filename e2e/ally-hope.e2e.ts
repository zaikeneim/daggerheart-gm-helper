import { expect, test, type Page } from '@playwright/test'

/** PG, Esperienza e alleato potente inventati. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

test('Esperienza pagata con la Speranza dell’alleato potente nello stesso tiro', async ({ page }) => {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    localStorage.setItem(`${k}pcs`, JSON.stringify([{ ...base, id: 'p', name: 'Eroe inventato', coreRules: 'manual', hope: 0, experiences: [{ name: 'Scalatore inventato', bonus: 2 }] }]))
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: 'imp~hope-fear~frame-il-regno-del-drago-mannaro', name: 'Modello inventato', source: 'import', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }
    campaign.weredragon = { version: 1, revision: 1, weapons: [], scene: { id: 'scene', combatId: null, bossIds: [], allyHope: 3, allyReady: true, appearance: 1, rewarded: [] } }
    localStorage.setItem(`${k}campaign`, JSON.stringify(campaign)); localStorage.setItem(`${k}log`, '[]')
  })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('p')
  await dice.getByLabel(/Scalatore inventato/).check()
  await dice.getByLabel('Speranze dell’alleato potente', { exact: true }).fill('1')
  await dice.getByLabel('Il PG è entro Lontana dall’alleato', { exact: true }).check()
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('3'); await dice.getByLabel('Dado Paura', { exact: true }).fill('7')
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).weredragon.scene.allyHope)).toBe(2)
  const pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(pc.hope).toBe(0)
})
