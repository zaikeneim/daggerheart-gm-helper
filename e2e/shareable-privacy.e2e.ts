import { expect, test } from '@playwright/test'

test('archiviazione: note solo nel campo GM, nessuna pubblicazione implicita', async ({ page, context }) => {
  await page.goto('/#/sessione')
  await page.getByRole('combobox', { name: 'Note di sessione', exact: true }).fill('PRIVATO: preparazione e segreto originale')
  await page.getByRole('button', { name: "Copia l'ultima riga nel diario", exact: true }).click()
  await page.getByRole('button', { name: 'Archivia nello storico', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Archivia nello storico', exact: true })
  await expect(d.locator('textarea').first()).toHaveValue('')
  await expect(d.getByRole('combobox', { name: 'Appunti privati del GM', exact: true })).toHaveValue(/PRIVATO/)
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('PRIVATO')
})

test('prompt: diario, fonti e conti privati restano esclusi anche dopo il reload', async ({ page }, info) => {
  await page.goto('/#/sessione')
  await page.getByRole('combobox', { name: 'Note di sessione', exact: true }).fill('PRIVATO sessione')
  await page.evaluate(() => {
    const campaignKey = 'daggerheart-gm-helper:campaign'
    const campaign = JSON.parse(localStorage.getItem(campaignKey)!)
    campaign.notes = 'PRIVATO campagna'
    campaign.history = [{ id: 'h', session: 1, title: 'Sessione 1', playerRecap: 'Recap approvato dai giocatori', gmNotes: 'PRIVATO storico', createdAt: 0, updatedAt: 0 }]
    localStorage.setItem(campaignKey, JSON.stringify(campaign))
    localStorage.setItem('daggerheart-gm-helper:log', JSON.stringify([
      { id: 'n', ts: 3, kind: 'note', text: 'PRIVATO diario' },
      { id: 'c', ts: 2, kind: 'countdown', text: 'PRIVATO conto: SCATTATO PRIVATO conseguenza' },
      { id: 'r', ts: 1, kind: 'rest', text: 'Riposo lungo: PRIVATO progetto' },
    ]))
  })
  await page.goto('/#/narrativa/ai'); await page.reload()
  const prompt = page.getByRole('textbox', { name: 'Testo da incollare nel chatbot', exact: true })
  await expect(prompt).not.toHaveValue(/PRIVATO/)
  await expect(prompt).toHaveValue(/Recap approvato dai giocatori/)
  await expect(prompt).toHaveValue(/Riposo lungo/)
  await expect(page.getByRole('checkbox', { name: /Note riservate/ })).toHaveCount(0)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.screenshot({ path: info.outputPath(`privacy-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
})
