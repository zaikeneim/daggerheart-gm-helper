import { expect, test } from '@playwright/test'

test('campagna narrativa: import unico, nuova campagna e crisi consultabili dopo ricarica', async ({ page }) => {
  const source = '# Le Isole di Prova\n\nUna campagna aperta.\n\n## Sessione zero e personaggi\n\nQuale isola proteggete?\n\n## Crisi: La diga\n\n### I luoghi della crisi\n\nI personaggi possono cercare un guado.\n\n## Crisi: La tempesta\n\n### Esiti aperti\n\nIl mondo cambia secondo le loro scelte.'
  await page.goto('/#/sessione')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Importa un file', exact: true }).click()
  await (await chooser).setFiles({ name: 'isole.md', mimeType: 'text/markdown', buffer: Buffer.from(source) })
  const dialog = page.getByRole('dialog', { name: 'Importa una campagna', exact: true })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Avventure')
  await dialog.getByRole('button', { name: 'Crea la campagna', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.reload()
  await expect(page.getByRole('button', { name: /Le Isole di Prova/ }).first()).toBeVisible()
  await page.goto('/#/campagna/avventura')
  await expect(page.getByText('La diga', { exact: true }).first()).toBeVisible()
  await page.getByText('La diga', { exact: true }).first().click()
  await expect(page.getByText('I luoghi della crisi', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('I personaggi possono cercare un guado.', { exact: false }).first()).toBeVisible()
})
