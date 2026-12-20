import { expect, type Page, test } from '@playwright/test'

/** «Inizia nuova sessione» si raggiunge dalla Sessione e dalla Command Palette, non solo da Dati e backup. */

const heading = (page: Page) => page.locator('.workspace-heading')

async function skipStarsWishes(page: Page, session: number) {
  const dialog = page.getByRole('dialog', { name: `Stelle e desideri della sessione ${session}?` })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Salta per questa volta' }).click()
  await expect(dialog).toHaveCount(0)
}

test('nuova sessione dall’intestazione della Sessione, senza cambiare vista', async ({ page }) => {
  await page.goto('/#/sessione')
  await expect(heading(page)).toContainText('Sessione 1')
  await heading(page).getByRole('button', { name: 'Inizia nuova sessione' }).click()
  await skipStarsWishes(page, 1)
  await expect(heading(page)).toContainText('Sessione 2')
  await expect(page).toHaveURL(/#\/sessione$/)
})

test('nuova sessione dalla Command Palette, con il promemoria di archiviazione', async ({ page }) => {
  await page.goto('/#/dati')
  await page.getByRole('checkbox', { name: 'Ricordami di archiviare la sessione prima di iniziarne una nuova' }).check()
  await page.goto('/#/sessione')
  const search = page.getByRole('button', { name: 'Cerca nel tavolo', exact: true })
  await search.focus()
  await page.keyboard.press('Control+k')
  await page.getByRole('searchbox', { name: 'Termine di ricerca' }).pressSequentially('nuova sessione')
  await page.keyboard.press('Enter')
  const archive = page.getByRole('dialog', { name: 'Archiviare prima della nuova sessione?' })
  await expect(archive).toBeFocused()
  await archive.getByRole('button', { name: 'Continua senza archiviare' }).press('Enter')
  await skipStarsWishes(page, 1)
  await expect(search).toBeFocused()
  await expect(heading(page)).toContainText('Sessione 2')
})

test('annullare nell’editor dello storico riporta il focus all’intestazione della plancia', async ({ page }) => {
  await page.goto('/#/dati')
  await page.getByRole('checkbox', { name: 'Ricordami di archiviare la sessione prima di iniziarne una nuova' }).check()
  await page.goto('/#/sessione')
  const start = heading(page).getByRole('button', { name: 'Inizia nuova sessione' })
  await start.press('Enter')
  await page.getByRole('button', { name: 'Archivia e continua' }).press('Enter')
  const editor = page.getByRole('dialog', { name: 'Archivia nello storico' })
  await expect(editor).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(editor).toBeHidden()
  await expect(start).toBeFocused()
  await expect(heading(page)).toContainText('Sessione 1')
})
