import { expect, test, type Page } from '@playwright/test'

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', (error) => errors.push(error.message))
})
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

test('lingua dell’app: inglese scelto in Dati, resta dopo la ricarica, si torna all’italiano', async ({ page, context }) => {
  await page.goto('/#/dati')
  await expect(page.locator('html')).toHaveAttribute('lang', 'it')
  await page.getByLabel('Lingua · Language').selectOption('en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  const nav = page.getByRole('navigation', { name: 'App sections' })
  await expect(nav.getByRole('link', { name: 'Data & backup' }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Roll dice' })).toBeVisible()
  await nav.getByRole('link', { name: 'Session', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Live session' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'First steps' })).toContainText('Import the rulebook')
  await expect(page).toHaveTitle(/^Session — Cuore della Tavola$/)

  // la scelta è del dispositivo: sopravvive alla ricarica e vale anche per una nuova finestra
  await page.reload()
  await expect(page.getByRole('button', { name: 'Spend Fear' })).toBeVisible()
  const other = await context.newPage()
  await other.goto('/#/compendio')
  await expect(other.locator('html')).toHaveAttribute('lang', 'en')
  await other.close()

  // ricerca nel tavolo
  await page.getByRole('button', { name: 'Search the table' }).click()
  const palette = page.getByRole('dialog', { name: 'Search the table' })
  await expect(palette.getByRole('combobox', { name: 'Result category' })).toContainText('All categories')
  await palette.getByRole('button', { name: 'Close' }).click()

  await page.goto('/#/dati')
  await page.getByLabel('Lingua · Language').selectOption('it')
  await expect(page.locator('html')).toHaveAttribute('lang', 'it')
  await expect(page.getByRole('button', { name: 'Tira dadi' })).toBeVisible()
})

const diary = (page: Page, name: string, text: string) =>
  page.getByRole('dialog', { name: 'Importa il diario delle sessioni', exact: true }).getByLabel('Documento del diario', { exact: true }).setInputFiles({ name, mimeType: 'text/markdown', buffer: Buffer.from(text) })

test('controllo della lingua dei file: l’app chiede se proseguire quando la lingua è diversa', async ({ page }) => {
  // app in italiano, diario in inglese (inventato): annullando non si legge nulla, proseguendo sì
  await page.goto('/#/campagna/storico')
  await page.getByRole('button', { name: 'Importa diario…' }).first().click()
  const english = '## Session 1 — The invented arrival\nThe heroes reach the gate and the guards ask who they are and what they want.'
  await diary(page, 'diary.md', english)
  let ask = page.getByRole('alertdialog', { name: 'Il file è in inglese' })
  await expect(ask).toContainText('L’app è in italiano: il testo del diario resterà come scritto.')
  await ask.getByRole('button', { name: 'Annulla' }).click()
  const dialog = page.getByRole('dialog', { name: 'Importa il diario delle sessioni', exact: true })
  await expect(dialog.getByRole('textbox', { name: 'Titolo della voce 1', exact: true })).toHaveCount(0)
  await diary(page, 'diary.md', english)
  await page.getByRole('alertdialog', { name: 'Il file è in inglese' }).getByRole('button', { name: 'Prosegui' }).click()
  await expect(dialog.getByRole('textbox', { name: 'Titolo della voce 1', exact: true })).toHaveValue('The invented arrival')

  // app in inglese, diario in italiano: la domanda arriva nella lingua dell'app
  await page.evaluate(() => localStorage.setItem('cuore-della-tavola:lingua', 'en'))
  await page.reload()
  await page.getByRole('button', { name: 'Importa diario…' }).first().click()
  await diary(page, 'diario.md', '## Sessione 1 — Arrivo inventato\nGli eroi arrivano alla porta e le guardie chiedono chi sono e che cosa vogliono.')
  ask = page.getByRole('alertdialog', { name: 'The file is in Italian' })
  await expect(ask).toContainText('The app is in English: the journal text will stay as written. Continue with the import?')
  await ask.getByRole('button', { name: 'Continue' }).click()
  await expect(dialog.getByRole('textbox', { name: 'Titolo della voce 1', exact: true })).toHaveValue('Arrivo inventato')

})
