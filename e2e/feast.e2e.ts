import { expect, test, type Page } from '@playwright/test'
async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pc = JSON.parse(localStorage.getItem(key)!)[0]
    localStorage.setItem(key, JSON.stringify([{ ...pc, id: 'p', name: 'Cuoco inventato', hope: 3, hpMarked: 3, stressMarked: 3, traits: { ...pc.traits, agility: 3 } }]))
    const campaign = JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!)
    campaign.feast = { enabled: true, ingredients: [{ id: 'i', ownerId: 'p', name: 'Ingrediente inventato', quantity: 2, flavors: { sweet: 3 } }], recipes: [] }
    localStorage.setItem('daggerheart-gm-helper:campaign', JSON.stringify(campaign))
  })
  await page.goto('/#/campagna/strumenti'); await page.reload()
  await page.getByText('Modulo Banchetto delle Bestie', { exact: true }).click()
}
test('Banchetto: dalla cottura al recupero nel riposo, una sola consumazione', async ({ page }, info) => {
  await seed(page)
  await page.getByLabel('Nome del piatto', { exact: true }).fill('Stufato inventato')
  await page.getByLabel('Metodo e descrizione', { exact: true }).fill('Cotto in una pentola di rame.')
  await page.getByRole('group', { name: 'Cuochi', exact: true }).getByRole('checkbox', { name: 'Cuoco inventato', exact: true }).check()
  await page.getByLabel('Porzioni da usare: Ingrediente inventato', { exact: true }).fill('1')
  await page.getByRole('button', { name: 'Inizia cottura e impegna ingredienti', exact: true }).click()
  await page.getByLabel('Risultati cottura al tavolo (vuoto = app)', { exact: true }).fill('2 2 2')
  await page.getByRole('button', { name: 'Conferma round di cottura', exact: true }).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].hpMarked)).toBe(3)
  await page.getByRole('button', { name: 'Consuma durante il riposo…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await expect(d.getByLabel('Prima mossa di Cuoco inventato', { exact: true })).toHaveValue('feast')
  await expect(d.getByLabel('Prima mossa di Cuoco inventato', { exact: true }).getByRole('option', { name: /^Curare/ })).toHaveCount(0)
  await d.getByLabel('Pasto hp di Cuoco inventato', { exact: true }).fill('2')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`banchetto-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const result = await page.evaluate(() => ({ p: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0], f: JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).feast }))
  expect(result.p.hpMarked).toBe(1); expect(result.f.meal.phase).toBe('consumed'); expect(result.f.recipes).toHaveLength(1); expect(result.f.ingredients[0].quantity).toBe(1)
  await d.getByRole('button', { name: 'Chiudi', exact: true }).filter({ hasText: 'Chiudi' }).click()
  await expect(page.getByRole('button', { name: 'Consuma durante il riposo…', exact: true })).toHaveCount(0)
})
test('spezie spendono una sola Speranza, e una seconda raccolta è bloccata', async ({ page }) => {
  await seed(page)
  await page.getByLabel('d12 spezie del tavolo (vuoto = app)', { exact: true }).fill('12')
  await page.getByRole('button', { name: 'Spezie · Cuoco inventato (1 Speranza)', exact: true }).click()
  await page.getByRole('button', { name: 'Spezie · Cuoco inventato (1 Speranza)', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('raccolta disponibile')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].hope)).toBe(2)
})
