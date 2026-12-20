import { expect, test } from '@playwright/test'

/** Revisione dell'avventura: spostare una nota della scena in un elenco e una voce fra elenchi */
test('nota del GM → PNG, poi PNG → Appendice, e ricarica', async ({ page }) => {
  await page.goto('/#/campagna/avventura')
  await page.getByRole('button', { name: 'Importa avventura…' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Importa un’avventura' })
  await dialog.getByText('Come preparare un file per l’import').click()
  await dialog.getByRole('button', { name: 'Prova con l’avventura d’esempio' }).click()
  await dialog.getByRole('button', { name: 'Salva l’avventura' }).click()
  await dialog.getByRole('button', { name: 'Apri l’avventura' }).click()
  await expect(page.getByRole('toolbar', { name: 'Azioni per Il Faro Spento' })).toBeVisible()

  const castTab = page.getByRole('button', { name: /^PNG \(\d+\)$/ })
  const before = Number((await castTab.textContent())!.match(/\d+/)![0])
  await page.getByRole('button', { name: 'Modifica', exact: true }).click()
  const move = page.getByRole('combobox', { name: 'Sposta la nota 1 in un elenco dell’avventura' })
  const note = await page.locator('.edit-paragraph:not(.read-aloud)').first().innerText()
  await move.selectOption({ label: 'PNG' })
  await expect(castTab).toHaveText(`PNG (${before + 1})`)

  await castTab.click()
  const name = page.getByRole('textbox', { name: 'Nome' }).last()
  const entryName = await name.inputValue()
  expect(note.replace(/\s+/g, ' ')).toContain(entryName.replace(/…$/, ''))
  await page.getByRole('combobox', { name: `Sposta ${entryName} in un altro elenco` }).selectOption({ label: 'Appendice' })
  await expect(castTab).toHaveText(`PNG (${before})`)
  await page.getByRole('button', { name: 'Fine modifiche' }).click()
  await page.reload()
  await page.getByRole('button', { name: /^Appendice \(\d+\)$/ }).click()
  await expect(page.locator('main')).toContainText(entryName.replace(/…$/, ''))
})
