import { expect, test, type Page } from '@playwright/test'

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', (error) => errors.push(error.message))
})
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

/** Quattro PG inventati (Guerriera, Druido, Ranger col compagno, Strega), con l'app in inglese */
async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const base = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    const weapon = { id: 'w', name: 'Lama inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd6', damageType: 'phy', burden: 1, feature: '' }
    const pc = (id: string, name: string, classId: string, subclass: string) => ({ ...base, id, name, classId, subclass, hope: 3, primaryWeapon: weapon, experiences: [{ name: 'Esperienza inventata', bonus: 2 }] })
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([
      pc('a', 'Guerriera inventata', 'warrior', 'Chiamata dello Sterminatore'),
      pc('b', 'Druido inventato', 'druid', 'Custode degli Elementi'),
      pc('c', 'Ranger inventato', 'ranger', 'Ferale'),
      pc('d', 'Strega inventata', 'witch', 'Strega Lunare'),
    ]))
    localStorage.setItem('cuore-della-tavola:lingua', 'en')
  })
}

test('schede dei PG in inglese: classe, origini, inventario, background, salita di livello, esportazione', async ({ page }, info) => {
  await seed(page)
  await page.goto('/#/pg')
  await page.reload()
  await expect(page.getByText('Warrior lvl 1 · Human Highborne')).toBeVisible()
  await expect(page.getByText('Druid lvl 1 · Human Highborne')).toBeVisible()

  // Scheda: nomi della classe, della sottoclasse e dei tratti dal manuale inglese, valori salvati in italiano
  await page.goto('/#/pg/a/scheda')
  const classSelect = page.getByRole('combobox', { name: 'Class', exact: true })
  await expect(classSelect.locator('option:checked')).toHaveText('Warrior')
  await expect(classSelect.locator('option:checked')).toHaveAttribute('value', 'warrior')
  const subclass = page.getByRole('combobox', { name: 'Subclass', exact: true })
  await expect(subclass.locator('option:checked')).toHaveText('Call of the Slayer')
  await expect(subclass.locator('option:checked')).toHaveAttribute('value', 'Chiamata dello Sterminatore')
  await expect(page.getByText('Hope feature: No Mercy (3 Hope)', { exact: false })).toBeVisible()
  await expect(page.getByText('Strength', { exact: true }).first()).toBeVisible()
  await page.screenshot({ path: info.outputPath('scheda-en.png'), fullPage: true })

  await page.goto('/#/pg/a/classe')
  await expect(page.getByText('Class features · Warrior').first()).toBeVisible()
  await expect(page.getByText('Subclass · Call of the Slayer').first()).toBeVisible()

  await page.goto('/#/pg/a/origini')
  await expect(page.getByRole('combobox', { name: 'Ancestry', exact: true }).locator('option:checked')).toHaveText('Human')
  await expect(page.getByText('from Human', { exact: false }).first()).toBeVisible()

  await page.goto('/#/pg/a/inventario')
  await expect(page.getByText('1 handful', { exact: true })).toBeVisible()

  await page.goto('/#/pg/a/storia')
  await expect(page.getByRole('button', { name: 'Generate questions · Warrior' })).toBeVisible()
  await page.getByRole('button', { name: 'Generate questions · Warrior' }).click()
  await expect(page.getByLabel('Suggestions for Warrior')).toContainText('?')

  // Druido e Ranger: Forma Bestiale e compagno
  await page.goto('/#/pg/b/scheda')
  await expect(page.getByText('Hope feature: Evolution (3 Hope)', { exact: false })).toBeVisible()
  await page.goto('/#/pg/c/classe')
  await expect(page.getByText('Companion', { exact: true }).first()).toBeVisible()
  await page.goto('/#/pg/d/scheda')
  await expect(page.getByRole('combobox', { name: 'Subclass', exact: true }).locator('option:checked')).toHaveText('Moon')

  // Salita di livello ed esportazione
  await page.goto('/#/pg/a/scheda')
  await page.getByRole('button', { name: 'Level up', exact: true }).click()
  const levelUp = page.getByRole('dialog', { name: 'Guerriera inventata: level 1 → 2' })
  await expect(levelUp.getByRole('heading', { name: 'Choose two advancements' })).toBeVisible()
  await expect(levelUp.getByRole('checkbox', { name: /^\+1 Evasion/ }).first()).toBeVisible()
  await expect(levelUp.getByRole('checkbox', { name: /^\+1 Hit Point slot/ }).first()).toBeVisible()
  await page.screenshot({ path: info.outputPath('livello-en.png'), fullPage: true })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Export…', exact: true }).first().click()
  await expect(page.getByRole('dialog', { name: 'Export the sheets' })).toBeVisible()
})
