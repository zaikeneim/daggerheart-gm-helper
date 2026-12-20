import { expect, type Page, test } from '@playwright/test'
import { fillField } from './fillField.ts'

/** Riservatezza (audit UX P3): ciò che il GM scrive per sé non arriva allo schermo dei giocatori */

const SECRET = 'SEGRETO-DEL-GM'

async function importExampleAdventure(page: Page) {
  await page.goto('/#/campagna/avventura')
  await page.getByRole('button', { name: 'Importa avventura…' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Importa un’avventura' })
  await dialog.getByText('Come preparare un file per l’import').click()
  await dialog.getByRole('button', { name: 'Prova con l’avventura d’esempio' }).click()
  await dialog.getByRole('button', { name: 'Salva l’avventura' }).click()
  await dialog.getByRole('button', { name: 'Apri l’avventura' }).click()
  await expect(page.getByRole('toolbar', { name: 'Azioni per Il Faro Spento' })).toBeVisible()
}

test('appunti di scena e dello storico restano al GM; testo da leggere e recap arrivano allo schermo', async ({ page, context }) => {
  await importExampleAdventure(page)
  await fillField(page.getByLabel('Appunti del GM per questa scena'), `${SECRET}: il guardiano mente`)
  await page.getByRole('button', { name: 'Mostra tutto sullo schermo' }).first().click()

  await page.goto('/#/campagna/storico')
  await page.getByRole('button', { name: '+ Nuova voce nello storico' }).click()
  const entry = page.getByRole('dialog', { name: 'Archivia nello storico' })
  await fillField(entry.getByLabel('Titolo'), 'Il molo')
  await fillField(entry.getByPlaceholder(/Eventi salienti/), 'Il gruppo ha trovato la barca rubata.')
  await fillField(entry.getByLabel('Appunti privati del GM'), `${SECRET}: il capitano è il traditore`)
  await entry.getByRole('checkbox', { name: 'Mostra ora ai giocatori sullo schermo secondario' }).check()
  await entry.getByRole('button', { name: 'Archivia nello storico' }).click()

  // i due segreti sono davvero salvati: senza, la loro assenza sullo schermo non proverebbe nulla
  const saved = await page.evaluate((s) => Object.values(localStorage).join('\n').split(s).length - 1, SECRET)
  expect(saved).toBe(2)

  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('.ps-recap')).toContainText('Il gruppo ha trovato la barca rubata.')
  // il testo da leggere della scena (inventato, avventura d'esempio) arriva: lo schermo non è vuoto per caso
  await expect(players.locator('body')).toContainText('odore di sale e di legno bagnato')
  await expect(players.locator('body')).not.toContainText(SECRET)
  expect(await players.content()).not.toContain(SECRET)
})

test('il GM cerca nel testo locale, mentre gli allegati rimossi e lo schermo giocatori restano fuori dai risultati', async ({ page, context }) => {
  await page.goto('/#/campagna/storico')
  await page.getByRole('button', { name: '+ Nuova voce nello storico' }).click()
  const entry = page.getByRole('dialog', { name: 'Archivia nello storico' })
  await entry.getByLabel('Titolo', { exact: true }).fill('Il faro di sale')
  await entry.getByPlaceholder(/Eventi salienti/).fill('Alla boa hanno trovato una lettera.')
  await entry.getByRole('checkbox', { name: 'Mostra ora ai giocatori sullo schermo secondario' }).check()
  await entry.getByRole('button', { name: 'Archivia nello storico' }).click()
  await page.getByText('Allegati privati (0)', { exact: true }).click()
  const upload = page.getByLabel('Aggiungi allegato (massimo 20 MB)')
  await upload.setInputFiles({ name: 'busta.txt', mimeType: 'text/plain', buffer: Buffer.from('La parola riservata è malacite. Lasciarla al GM.') })
  await expect(page.getByRole('button', { name: 'Rimuovi allegato busta.txt' })).toBeVisible()
  await upload.setInputFiles({ name: 'sfondo.html', mimeType: 'text/html', buffer: Buffer.from('<p>malacite</p>') })
  await expect(page.getByRole('button', { name: 'Rimuovi allegato sfondo.html' })).toBeVisible()

  const openSearch = async () => {
    await page.goto('/#/sessione')
    await page.keyboard.press('Control+k')
    const palette = page.getByRole('dialog', { name: 'Cerca nel tavolo', exact: true })
    await palette.getByLabel('Categoria dei risultati').selectOption({ label: 'Documenti' })
    await palette.getByRole('searchbox').fill('malacite')
    await expect(palette.getByText('0 risultati')).toBeVisible()
    await palette.getByRole('button', { name: 'Cerca nel testo degli allegati' }).click()
    return palette
  }
  const palette = await openSearch()
  await expect(palette.getByText('Documenti letti: 1')).toBeVisible()
  await palette.getByRole('button', { name: 'busta.txt Documenti' }).click()
  await expect(palette.getByText('Estratto dell’allegato', { exact: true })).toBeVisible()
  await expect(palette.getByText('La parola riservata è malacite. Lasciarla al GM.')).toBeVisible()
  await expect(page).toHaveURL(/#\/sessione$/)
  await page.keyboard.press('Escape')
  await expect(palette).toBeHidden()

  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('.ps-recap')).toContainText('Alla boa hanno trovato una lettera.')
  await expect(players.locator('body')).not.toContainText('malacite')

  await page.goto('/#/campagna/storico')
  await page.getByText('Allegati privati (2)', { exact: true }).click()
  await page.getByRole('button', { name: 'Rimuovi allegato busta.txt' }).click()
  await expect(page.getByText('Allegati privati (1)', { exact: true })).toBeVisible()
  const after = await openSearch()
  await expect(after.getByText('Documenti letti: 0')).toBeVisible()
  await expect(after.getByRole('button', { name: 'busta.txt Documenti' })).toHaveCount(0)
  await expect(after.getByRole('button', { name: 'sfondo.html Documenti' })).toHaveCount(0)
})
