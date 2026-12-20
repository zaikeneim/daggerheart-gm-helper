import { expect, test } from '@playwright/test'

/** Compendio: avversari e ambienti delle avventure della campagna, con etichetta e filtro */
test('etichetta e filtro per avventura negli avversari e negli ambienti', async ({ page }) => {
  await page.goto('/#/campagna/avventura')
  await page.getByRole('button', { name: 'Importa avventura…' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Importa un’avventura' })
  await dialog.getByText('Come preparare un file per l’import').click()
  await dialog.getByRole('button', { name: 'Prova con l’avventura d’esempio' }).click()
  await dialog.getByRole('button', { name: 'Salva l’avventura' }).click()
  await dialog.getByRole('button', { name: 'Apri l’avventura' }).click()
  await expect(page.getByRole('toolbar', { name: 'Azioni per Il Faro Spento' })).toBeVisible()

  // un avversario inventato fuori dall'avventura: il filtro deve escluderlo
  await page.goto('/#/compendio/avversari')
  await page.getByRole('button', { name: '+ Nuovo' }).click()
  const editor = page.getByRole('dialog')
  await editor.getByRole('textbox', { name: 'Nome', exact: true }).fill('Gabbiano inventato')
  await editor.getByRole('button', { name: 'Salva' }).click()

  const list = page.locator('.split aside')
  await expect(list.getByRole('button', { name: /Granchio delle secche/ })).toContainText('Il Faro Spento')
  await expect(list.getByRole('button', { name: /Gabbiano inventato/ })).not.toContainText('Il Faro Spento')
  await page.getByRole('combobox', { name: 'Filtra per avventura' }).selectOption({ label: 'Il Faro Spento' })
  await expect(list.getByRole('button', { name: /Granchio delle secche/ })).toBeVisible()
  await expect(list.getByRole('button', { name: /Gabbiano inventato/ })).toHaveCount(0)

  await page.goto('/#/compendio/ambienti')
  await expect(list.getByRole('button', { name: /Scogliera battuta dal vento/ })).toContainText('Il Faro Spento')
  await page.getByRole('combobox', { name: 'Filtra per avventura' }).selectOption({ label: 'Il Faro Spento' })
  await expect(list.locator('button.card')).toHaveCount(1)
})
