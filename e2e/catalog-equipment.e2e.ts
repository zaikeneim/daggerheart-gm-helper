import { expect, test } from '@playwright/test'

test('armi, armature e bottino usano la stessa preferenza di vista e hanno anteprime nella ricerca', async ({ page }) => {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const data = {
      weapons: [
        { id: 'weapon-catalog', name: 'Sciabola di salgemma', tier: 2, category: 'primary', trait: 'Agility', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, source: 'custom', feature: 'Una lega di sale e rame.' },
        { id: 'wand-catalog', name: 'Verga crepuscolare', tier: 1, category: 'secondary', trait: 'Knowledge', range: 'Close', damage: 'd6', damageType: 'mag', burden: 1, source: 'custom', feature: '' },
      ],
      armors: [{ id: 'armor-catalog', name: 'Mantello di lichene', tier: 2, baseMajor: 8, baseSevere: 17, baseScore: 4, source: 'custom', feature: 'Fodera rimovibile.' }],
      loot: [{ id: 'loot-catalog', name: 'Fiala di bruma', kind: 'consumable', roll: 14, source: 'custom', text: 'Una nebbia sul sentiero.' }],
    }
    for (const [field, entries] of Object.entries(data)) localStorage.setItem(`daggerheart-gm-helper:${field}`, JSON.stringify(entries))
  })
  await page.goto('/#/compendio/armi')
  await page.reload()
  const layouts = page.getByRole('group', { name: 'Vista delle armi' })
  await expect(layouts.getByRole('button', { name: 'Tabella' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('table').getByText('Sciabola di salgemma')).toBeVisible()
  await page.getByLabel('Filtra per rango').selectOption('2')
  await layouts.getByRole('button', { name: 'Griglia' }).click()
  const weapon = page.getByRole('button', { name: /Sciabola di salgemma/ })
  await expect(weapon).toBeVisible()
  await expect(page.getByRole('button', { name: /Verga crepuscolare/ })).toHaveCount(0)
  await weapon.click()
  await expect(page.getByText('Una lega di sale e rame.', { exact: true })).toBeVisible()

  await page.goto('/#/compendio/armature')
  await expect(page.getByRole('button', { name: /Mantello di lichene.*Soglie base 8\/17.*Armatura 4/ })).toBeVisible()
  await page.goto('/#/compendio/bottino')
  await page.getByRole('combobox').selectOption('consumable')
  await expect(page.getByRole('button', { name: /Fiala di bruma.*Tiro 14/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tira', exact: true })).toBeVisible()

  await page.goto('/#/sessione')
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog', { name: 'Cerca nel tavolo', exact: true })
  await search.getByRole('searchbox').fill('sciabola salgemma')
  await search.getByRole('button', { name: 'Sciabola di salgemma Armi' }).click()
  await expect(search.getByText('Una lega di sale e rame.', { exact: true })).toBeVisible()
  await search.getByRole('button', { name: 'Apri la sezione' }).click()
  await expect(page).toHaveURL(/#\/compendio\/armi$/)
})
