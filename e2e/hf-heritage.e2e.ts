import { expect, test, type Page } from '@playwright/test'

/** Personaggi, Esperienze e valori inventati; solo nomi di origini e comunità. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, pcs: Record<string, unknown>[], route = '/#/sessione') {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((pcs) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    localStorage.setItem(`${k}pcs`, JSON.stringify(pcs.map((p) => ({ ...base, coreRules: 'manual', level: 3, hope: 4, stressMarked: 0, hpMarked: 0, effects: [], resources: [], ...p }))))
    localStorage.setItem(`${k}log`, '[]')
  }, pcs)
  await page.goto(route); await page.reload()
}
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))

test('Ignifugo: il danno da fiamme confermato non segna PF', async ({ page }) => {
  await seed(page, [{ id: 'p', name: 'Brace inventata', ancestry: 'Stirpe della Brace' }])
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Brace inventata', exact: true }) })
  await card.getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Danni a Brace inventata', exact: true })
  await modal.getByRole('spinbutton', { name: 'Danno', exact: true }).fill('12')
  await modal.getByLabel('Danno da fiamme naturali o magiche · Ignifugo: immune', { exact: true }).check()
  await modal.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect.poll(async () => (await read(page))[0].hpMarked).toBe(0)
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!))
  expect(log[0].text).toContain('Ignifugo')
})

test('Nuova Famiglia: l’Esperienza dell’alleato al tiro, 1 Speranza e una volta per riposo', async ({ page }) => {
  await seed(page, [{ id: 'e', name: 'Esule inventato', community: 'Esule', experiences: [] }, { id: 'a', name: 'Alleato inventato', experiences: [{ name: 'Marinaio inventato', bonus: 2 }] }])
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('e')
  await dice.getByLabel('Nuova Famiglia', { exact: true }).selectOption('a:0')
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('3'); await dice.getByLabel('Dado Paura', { exact: true }).fill('5')
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
  const s = await read(page), roll = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:lastRoll')!))
  expect(s[0].hope).toBe(3)
  expect(s[0].resources.some((r: { id: string; current: number }) => r.id === 'hf:new-family' && r.current === 0)).toBe(true)
  // il bonus dell'Esperienza presa in prestito è registrato nel diario insieme al costo
  // Agilità predefinita +2 e Esperienza dell'alleato +2
  expect(roll).toMatchObject({ hope: 3, fear: 5, total: 12 })
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!))
  expect(log.some((e: { text: string }) => e.text.includes('Nuova Famiglia, Esperienza «Marinaio inventato» di un alleato +2'))).toBe(true)
  await expect(dice.getByLabel('Nuova Famiglia', { exact: true })).toHaveCount(0)
})

test('Oasi: nel riposo breve il d4 della mossa si ripete e si tiene il più alto', async ({ page }) => {
  await seed(page, [{ id: 'd', name: 'Desertica inventata', community: 'Desertica' }, { id: 'a', name: 'Ferito inventato', hpMarked: 5 }])
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await d.getByLabel('Prima mossa di Ferito inventato', { exact: true }).selectOption('wounds')
  await d.getByLabel('Dado mossa 1 di Ferito inventato', { exact: true }).fill('1')
  await d.getByLabel('Oasi mossa 1 di Ferito inventato', { exact: true }).selectOption('d')
  await d.getByLabel('Secondo d4 Oasi mossa 1 di Ferito inventato', { exact: true }).fill('2')
  await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  // livello 3, rango 2: 2 + 2 = 4 PF recuperati
  await expect.poll(async () => (await read(page))[1].hpMarked).toBe(1)
})
