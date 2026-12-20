import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const pc = { ...base, id: 'vampire', name: 'Vampiro inventato', classId: 'bard', subclass: 'Trovatore', subclassStage: 'foundation', coreRules: 'manual', hope: 2, primaryWeapon: null, secondaryWeapon: null, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, hf: { transformation: 'vampire', feedTokens: 2 } }
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc])); localStorage.setItem(`${key}fear`, '4')
  })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('vampire')
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  return dice
}
const saved = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:', pc = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
  return { tokens: pc.hf.feedTokens, hope: pc.hope, fear: Number(localStorage.getItem(`${key}fear`)), last: JSON.parse(localStorage.getItem(`${key}lastRoll`)!) }
})
const feed = (dice: Locator) => dice.getByRole('checkbox', { name: /^1 segnalino Nutrirsi: Dado Paura d20/ })
async function register(dice: Locator, fear: number) {
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('2')
  await dice.getByLabel('Dado Paura', { exact: true }).fill(String(fear))
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}

test('Nutrirsi: il tiro azione applicato usa d20 e consuma esattamente un gettone', async ({ page }) => {
  const dice = await seed(page)
  await expect(dice.getByLabel('Dado Paura', { exact: true })).toHaveAttribute('max', '12')
  await feed(dice).check()
  await expect(dice.getByLabel('Dado Paura', { exact: true })).toHaveAttribute('max', '20')
  await register(dice, 17)
  const after = await saved(page)
  expect(after.tokens).toBe(1); expect(after.hope).toBe(2); expect(after.fear).toBe(5)
  expect(after.last).toMatchObject({ hope: 2, fear: 17, reaction: false })
  await page.reload(); expect((await saved(page)).tokens).toBe(1)
})

test('Nutrirsi selezionato resta inattivo nelle reazioni e torna disponibile nella successiva azione', async ({ page }) => {
  const dice = await seed(page); await feed(dice).check()
  await dice.getByLabel('Tiro di reazione', { exact: true }).check()
  await expect(feed(dice)).toBeDisabled(); await expect(feed(dice)).toBeChecked()
  await expect(dice.getByLabel('Dado Paura', { exact: true })).toHaveAttribute('max', '12')
  await register(dice, 11)
  expect((await saved(page)).tokens).toBe(2)
  expect((await saved(page)).last).toMatchObject({ hope: 2, fear: 11, reaction: true })
  await dice.getByLabel('Tiro di reazione', { exact: true }).uncheck()
  await expect(feed(dice)).toBeEnabled(); await expect(feed(dice)).toBeChecked()
  await expect(dice.getByLabel('Dado Paura', { exact: true })).toHaveAttribute('max', '20')
  await register(dice, 17); expect((await saved(page)).tokens).toBe(1)
})

test('Nutrirsi selezionato non cambia dado o riserve nell’anteprima senza applicazione', async ({ page }) => {
  const dice = await seed(page); await feed(dice).check()
  await dice.getByLabel('Applica Speranza/Paura', { exact: true }).uncheck()
  await expect(feed(dice)).toBeDisabled(); await expect(feed(dice)).toBeChecked()
  await expect(dice.getByLabel('Dado Paura', { exact: true })).toHaveAttribute('max', '12')
  await register(dice, 11)
  const after = await saved(page)
  expect(after.tokens).toBe(2); expect(after.hope).toBe(2); expect(after.fear).toBe(4)
  expect(after.last).toMatchObject({ hope: 2, fear: 11, reaction: false })
  await dice.getByLabel('Applica Speranza/Paura', { exact: true }).check()
  await expect(feed(dice)).toBeEnabled(); await expect(feed(dice)).toBeChecked()
  await expect(dice.getByLabel('Dado Paura', { exact: true })).toHaveAttribute('max', '20')
})

test('Nutrirsi non sovrascrive gettoni modificati soltanto nel salvataggio prima del tiro', async ({ page }) => {
  const dice = await seed(page); await feed(dice).check()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].hf.feedTokens = 0; localStorage.setItem(key, JSON.stringify(pcs))
  })
  const before = await saved(page)
  const original = await page.evaluate(() => ({ pcs: localStorage.getItem('daggerheart-gm-helper:pcs'), log: localStorage.getItem('daggerheart-gm-helper:log') }))
  await register(dice, 17)
  await expect(dice.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await saved(page)).toEqual(before)
  expect(await page.evaluate(() => ({ pcs: localStorage.getItem('daggerheart-gm-helper:pcs'), log: localStorage.getItem('daggerheart-gm-helper:log') }))).toEqual(original)
})
