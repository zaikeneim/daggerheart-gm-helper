import { expect, test, type Page } from '@playwright/test'

/** Stelle e desideri: giocatori, personaggi e desideri inventati. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    localStorage.setItem(`${k}pcs`, JSON.stringify([{ ...base, id: 'a', name: 'Lia inventata', player: 'Marta' }, { ...base, id: 'b', name: 'Oren inventato', player: 'Paolo' }]))
  })
}
const history = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).history as { session: number; feedback?: { stars: { from: string; toPcId?: string; text: string }[]; wishes: { from: string; text: string; status: string; resolvedSession?: number }[] } }[])

test('Storico: giro di stelle e desideri, desideri aperti tra le sessioni, privacy dello schermo giocatori', async ({ page, context }, info) => {
  await seed(page)
  await page.goto('/#/campagna/storico'); await page.reload()
  await page.getByRole('button', { name: 'Raccogli stelle e desideri · sessione 1…', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Stelle e desideri · sessione 1', exact: true })
  await dialog.getByRole('textbox', { name: 'Stella di Marta', exact: true }).fill('Oren che tiene il ponte da solo')
  await dialog.getByRole('combobox', { name: 'Stella di Marta dedicata a', exact: true }).selectOption('b')
  await dialog.getByRole('textbox', { name: 'Stella di GM', exact: true }).fill('La trattativa con la gilda')
  await dialog.getByRole('textbox', { name: 'Desiderio di Paolo', exact: true }).fill('Tornare alla torre allagata')
  await dialog.getByRole('textbox', { name: 'Desiderio di Marta', exact: true }).fill('Più scene in città')
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.screenshot({ path: info.outputPath(`stelle-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await dialog.getByRole('button', { name: 'Salva stelle e desideri', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.reload()
  const saved = await history(page)
  expect(saved[0].feedback!.stars.map((s) => [s.from, s.toPcId, s.text])).toEqual([['Marta', 'b', 'Oren che tiene il ponte da solo'], ['GM', undefined, 'La trattativa con la gilda']])
  const open = page.getByRole('list', { name: 'Desideri aperti', exact: true })
  await expect(open.getByRole('listitem')).toHaveCount(2)
  await expect(page.getByLabel('Stelle e desideri della sessione 1', { exact: true })).toContainText('Oren inventato')
  await open.getByRole('listitem').filter({ hasText: 'Tornare alla torre allagata' }).getByRole('button', { name: 'Esaudito', exact: true }).click()
  await expect(open.getByRole('listitem')).toHaveCount(1)
  expect((await history(page))[0].feedback!.wishes.find((w) => w.text === 'Tornare alla torre allagata')).toMatchObject({ status: 'granted', resolvedSession: 1 })
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('Tornare alla torre allagata')
  await expect(players.locator('body')).not.toContainText('Oren che tiene il ponte da solo')
})

test('Nuova sessione: il promemoria raccoglie stelle e desideri e poi avanza la sessione', async ({ page }) => {
  await seed(page)
  await page.goto('/#/dati'); await page.reload()
  await page.getByRole('button', { name: 'Inizia nuova sessione', exact: true }).click()
  await page.getByRole('dialog', { name: 'Stelle e desideri della sessione 1?', exact: true }).getByRole('button', { name: 'Raccogli e continua', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Stelle e desideri · sessione 1', exact: true })
  await dialog.getByRole('textbox', { name: 'Desiderio di GM', exact: true }).fill('Un’intera sessione di viaggio')
  await dialog.getByRole('button', { name: 'Salva stelle e desideri', exact: true }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:session')!))).toBe(2)
  expect((await history(page))[0].feedback!.wishes).toMatchObject([{ from: 'GM', text: 'Un’intera sessione di viaggio', status: 'open' }])
  await page.goto('/#/campagna/storico')
  await expect(page.getByRole('button', { name: 'Raccogli stelle e desideri · sessione 2…', exact: true })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Desideri aperti', exact: true })).toContainText('S1')
})
