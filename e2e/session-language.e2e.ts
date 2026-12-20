import { expect, test, type Page } from '@playwright/test'

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', (error) => errors.push(error.message))
})
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

/** Un PG e uno scontro inventati, con l'app in inglese */
async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const base = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    const weapon = { id: 'w', name: 'Lama inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd6', damageType: 'phy', burden: 1, feature: '' }
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([{ ...base, id: 'p', name: 'Eroina inventata', classId: 'warrior', subclass: 'Chiamata dello Sterminatore', hope: 3, primaryWeapon: weapon }]))
    const template = { id: 't', name: 'Bestia inventata', source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 2, damage: '1d8+2', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Morso inventato', experiences: [], features: [] }
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Bestia uno', template, hpMarked: 1, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: ['vulnerable'], notes: '' }] }))
    localStorage.setItem('daggerheart-gm-helper:fear', '4')
    localStorage.setItem('cuore-della-tavola:lingua', 'en')
  })
}

test('Sessione, Scontro, Conti alla rovescia e dadi in inglese', async ({ page }, info) => {
  await seed(page)
  await page.goto('/#/sessione')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Go to the combat' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'The party' })).toBeVisible()
  await expect(page.getByText('Warrior · Level 1').first()).toBeVisible()
  await expect(page.getByText('Lama inventata +1 · Melee · 1d6+1').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Takes damage' }).first()).toBeVisible()
  await expect(page.getByText('Last backup: never.')).toBeVisible()

  await page.goto('/#/scontro')
  const pace = page.getByRole('combobox', { name: 'Combat pace' })
  await expect(pace.locator('option').first()).toHaveText('Spotlight (core rule)')
  await expect(page.getByText('Protects its own territory', { exact: false }).or(page.getByText('Typical intents', { exact: false })).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Vulnerable' }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Opportunity / Experiences…' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('scontro-en.png'), fullPage: true })

  await page.goto('/#/conti')
  await page.getByRole('button', { name: '+ New countdown' }).click()
  const dialog = page.getByRole('dialog', { name: 'New countdown' })
  await expect(dialog.getByRole('combobox', { name: 'Behavior' })).toContainText('Standard (triggers once)')
  await dialog.getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: 'Roll dice' }).click()
  const dice = page.getByRole('complementary', { name: 'Dice roll' })
  await expect(dice.getByRole('heading', { name: 'Dice rolls' })).toBeVisible()
  await expect(dice.getByRole('button', { name: 'Duality (PC)' })).toBeVisible()
  await dice.getByRole('combobox', { name: 'Character' }).selectOption({ label: 'Eroina inventata' })
  await expect(dice.getByRole('combobox', { name: 'Trait' })).toContainText('Agility')
  await dice.getByRole('button', { name: 'Roll the Duality Dice' }).click()
  await expect(dice.getByText(/with (Hope|Fear)|Critical/).first()).toBeVisible()
  await page.screenshot({ path: info.outputPath('dadi-en.png'), fullPage: true })
})
