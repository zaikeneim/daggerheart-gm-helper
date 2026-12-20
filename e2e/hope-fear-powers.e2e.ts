import { expect, test, type Page } from '@playwright/test'
async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', p = JSON.parse(localStorage.getItem(key)!)[0]
    localStorage.setItem(key, JSON.stringify([
      { ...p, id: 't', name: 'Eroe della Marea inventato', ancestry: 'Stirpe della Marea', classId: 'wizard', subclass: 'Scuola del Sapere', hope: 3 },
      { ...p, id: 'r', name: 'Eroe Rustico inventato', community: 'Rustica', hope: 4 },
      { ...p, id: 'm', name: 'Marziale inventato', classId: 'brawler', subclass: 'Artista Marziale', subclassStage: 'mastery', level: 8, hope: 1, stressMarked: 3 },
      { ...p, id: 'a', name: 'Alleato inventato', hope: 1, hpMarked: 3 },
    ]))
  })
  await page.goto('/#/sessione'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
async function open(page: Page, name: string, id: string) {
  await page.locator('.card').filter({ has: page.getByRole('heading', { name, exact: true }) }).getByRole('button', { name: 'Privilegi e capacità…', exact: true }).click()
  const d = page.getByRole('dialog', { name: `Privilegi · ${name}`, exact: true })
  await d.getByRole('combobox', { name: 'Privilegio da usare', exact: true }).selectOption(id)
  return d
}
async function apply(d: ReturnType<Page['getByRole']>) {
  await d.getByLabel('Confermo momento, portata e presupposti narrativi del privilegio', { exact: true }).check()
  await d.getByRole('button', { name: 'Applica privilegio e costi', exact: true }).click()
}
test('Marea cura un PF pagando il proprietario; Oltre il Limite assegna solo i propri recuperi', async ({ page }) => {
  await seed(page)
  let d = await open(page, 'Eroe della Marea inventato', 'hf-tide-heal')
  await d.getByRole('radio', { name: 'Alleato inventato', exact: true }).check()
  await apply(d)
  let pcs = await read(page)
  expect(pcs[0].stressMarked).toBe(1); expect(pcs[3].hpMarked).toBe(2)
  d = await open(page, 'Eroe della Marea inventato', 'hf-tide-heal')
  await expect(d.getByRole('button', { name: 'Applica privilegio e costi', exact: true })).toBeDisabled()
  await d.getByRole('button', { name: 'Annulla', exact: true }).click()
  await apply(await open(page, 'Marziale inventato', 'hf-beyond-limit'))
  pcs = await read(page)
  expect(pcs[2]).toMatchObject({ hope: 2, stressMarked: 2 })
  await page.reload()
  d = await open(page, 'Marziale inventato', 'hf-beyond-limit')
  await expect(d.getByRole('combobox', { name: 'Privilegio da usare', exact: true })).toContainText('Oltre il Limite · 0 usi disponibili')
})
test('Coesa non crea Speranza, destinatario e quantità confermati, ricarica persistente', async ({ page }, info) => {
  await seed(page)
  const d = await open(page, 'Eroe Rustico inventato', 'hf-rustic-transfer')
  await d.getByRole('radio', { name: 'Alleato inventato', exact: true }).check()
  await d.getByLabel('Speranza da trasferire', { exact: true }).fill('3')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`coesa-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  expect((await read(page))[1].hope).toBe(4)
  await apply(d)
  const pcs = await read(page)
  expect(pcs[1].hope).toBe(1); expect(pcs[3].hope).toBe(4)
  await page.reload()
  const again = await open(page, 'Eroe Rustico inventato', 'hf-rustic-transfer')
  await expect(again.getByRole('combobox', { name: 'Privilegio da usare', exact: true })).toContainText('Coesa · 0 usi disponibili')
})
