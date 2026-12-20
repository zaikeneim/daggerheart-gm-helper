import { expect, test, type Page } from '@playwright/test'
import { fillField } from './fillField.ts'

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', (error) => errors.push(error.message))
})
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

/** Tre Orde «dei manuali», un'arma, un'armatura e un bottino inventati, con l'app in inglese */
async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const horde = (n: number, difficulty: number) => ({ id: `imp-orda-${n}`, name: `Orda inventata ${n}`, source: 'import', tier: 2, type: 'Horde', description: '', motives: '', difficulty, major: 10, severe: 20, hp: 7, stress: 3, atk: 2, attackName: 'Morsi', range: 'Melee', damage: '2d6+3', damageType: 'phy', experiences: [], features: [], hordePerHp: 2, hordeDamage: '2d4+1' })
    const data = {
      adversaries: [horde(1, 13), horde(2, 15), horde(3, 14)],
      weapons: [{ id: 'w', name: 'Sciabola inventata', tier: 2, category: 'primary', trait: 'Agility', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, source: 'custom', feature: '' }],
      armors: [{ id: 'a', name: 'Mantello inventato', tier: 2, baseMajor: 8, baseSevere: 17, baseScore: 4, source: 'custom', feature: '' }],
      loot: [{ id: 'l', name: 'Fiala inventata', kind: 'consumable', roll: 14, source: 'custom', text: 'Una nebbia inventata.' }],
    }
    for (const [field, entries] of Object.entries(data)) localStorage.setItem(`daggerheart-gm-helper:${field}`, JSON.stringify(entries))
    localStorage.setItem('cuore-della-tavola:lingua', 'en')
  })
}

test('Compendio in inglese: schede, generatore dalle regole, equipaggiamento e classi della casa', async ({ page }, info) => {
  await seed(page)
  await page.goto('/#/compendio/avversari')
  await page.reload()

  // Schede raggruppate e filtri
  const sections = page.getByRole('group', { name: 'Compendium sections' })
  await expect(sections.getByRole('group', { name: 'Adversaries and environments' })).toBeVisible()
  await expect(sections.getByText('Adversaries (3)')).toBeVisible()
  await expect(sections.getByText('Beastforms (0)')).toBeVisible()
  await expect(page.getByLabel('Filter by type').locator('option', { hasText: 'Horde' })).toHaveCount(1)
  await expect(page.getByLabel('Filter by origin').locator('option', { hasText: 'From the rulebooks' })).toHaveCount(1)

  // Generatore dalle regole: nome dei tipi, plurali, origine dei valori e controlli
  await page.getByRole('button', { name: 'From the rules…' }).click()
  const builder = page.getByRole('dialog', { name: 'New adversary from the rules' })
  await builder.getByLabel('Tier').selectOption('2')
  await expect(builder.getByLabel('Type').locator('option[value="Horde"]')).toHaveText('Horde (2 BP)')
  await builder.getByLabel('Type').selectOption('Horde')
  const table = builder.getByRole('table', { name: 'Proposed values' })
  await expect(table.locator('caption')).toHaveText('Based on 3 official stat blocks of tier 2.')
  await expect(table.getByRole('row', { name: /^Difficulty/ })).toContainText('14median of 3 stat blocks in the compendium')
  await expect(table.getByRole('row', { name: /^Damage type/ })).toContainText('physical')
  await expect(table.getByRole('row', { name: /^Range/ })).toContainText('Melee')
  await builder.getByRole('button', { name: 'Continue in the editor' }).click()
  const editor = page.getByRole('dialog', { name: 'New adversary' })
  await expect(editor.getByLabel('Horde (X/HP)')).toHaveValue('2')
  await fillField(editor.getByLabel('Difficulty'), '22')
  await expect(editor.getByText('Difficulty 22: the median of 3 stat blocks of the same tier and type is 14.')).toBeVisible()
  await page.screenshot({ path: info.outputPath('generatore-en.png'), fullPage: true })
  await editor.getByRole('button', { name: 'Cancel' }).click()

  // Equipaggiamento: filtri, vista e sottotitoli delle voci
  await page.goto('/#/compendio/armi')
  await expect(page.getByLabel('Filter by category').locator('option', { hasText: 'Primary and secondary' })).toHaveCount(1)
  await page.getByRole('group', { name: 'Weapon view' }).getByRole('button', { name: 'Grid' }).click()
  await expect(page.getByRole('button', { name: /Sciabola inventata.*Tier 2.*Primary/ })).toBeVisible()
  await page.goto('/#/compendio/armature')
  await expect(page.getByRole('button', { name: /Mantello inventato.*Base thresholds 8\/17.*Armor 4/ })).toBeVisible()
  await page.goto('/#/compendio/bottino')
  await page.getByRole('combobox').selectOption('consumable')
  await expect(page.getByRole('button', { name: /Fiala inventata.*Consumable · Roll 14/ })).toBeVisible()
  await expect(page.getByText('Random loot')).toBeVisible()

  // Classi della casa: elenco vuoto e editor
  await page.goto('/#/compendio/classi')
  await expect(page.getByText('No homebrew class. Create one from scratch or starting from the values of a rulebook class.')).toBeVisible()
  await page.getByRole('button', { name: '+ New class' }).click()
  const classEditor = page.getByRole('dialog', { name: 'New homebrew class' })
  await expect(classEditor.getByLabel('Starting Evasion')).toBeVisible()
  await expect(classEditor.getByRole('button', { name: 'Add a subclass' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('classe-en.png'), fullPage: true })
})
